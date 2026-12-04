using System;
using System.Collections.Generic;
using TheyWillDescend.Presentation.Audio;
using TheyWillDescend.Presentation.Cameras;
using TheyWillDescend.Presentation.Infrastructure;
using UnityEngine;
using VContainer;

namespace TheyWillDescend.Presentation.City
{
    /// <summary>
    /// Реестр аудио-ячеек. Ячейка — динамический кластер построек: первая постройка
    /// рождает ячейку, следующие притягиваются к ближайшей неполной ячейке в радиусе
    /// привязки (по центроиду или по любой её постройке), на лимите открывается
    /// новая. Пустая ячейка перестаёт существовать вместе с инстансом.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class AudioZoneManager : MonoBehaviour
    {
        [Header("References")]
        [SerializeField] AudioZoneSettings settings;
        [SerializeField] AudioVisibilityChecker visibilityChecker;

        /// <summary>Живые ячейки. Порядок не фиксирован — идентификатор у каждой свой.</summary>
        private readonly List<AudioCell> _cells = new();

        /// <summary>Следующий сквозной id ячейки (для логов и подписей).</summary>
        private int _nextCellId;

        /// <summary>Счётчик кадров между тиками.</summary>
        private int _frameCounter;

        /// <summary>Кадров между тиками.</summary>
        const int TickFrames = 2;

        /// <summary>Отвязывали постройку — есть шанс опустевшей ячейки, прогнать чистку.</summary>
        private bool _pruneNeeded;

        /// <summary>
        /// Изменилась ли топология: ячейку добавили, удалили, или сдвинули её
        /// центроид. Вместе с движением камеры это единственный повод пересчитать
        /// видимость — без них конус тот же, состав тот же.
        /// </summary>
        private bool _topologyDirty;

        /// <summary>RTS-контроллер камеры: скорость для доплера FlyBy.</summary>
        RTSCameraController _rtsController;

        AudioService _audio;

        // ===== Макро-зоны (тотальный слой полного зума) =====

        /// <summary>Сетка макро-зон: 3×3 квадрата поверх всей карты.</summary>
        const int MacroGrid = 3;

        /// <summary>Макро-зоны. Создаются лениво при первом полном зуме, живут до Dispose.</summary>
        private AudioMacroZone[] _macroZones;

        public AudioZoneSettings Settings => settings;
        public AudioVisibilityChecker VisibilityChecker => visibilityChecker;

        /// <summary>Живые ячейки (только для чтения).</summary>
        public IReadOnlyList<AudioCell> Cells => _cells;

        /// <summary>Банки сейчас выгрузятся: инстансы на их ивентах надо заглушить.</summary>
        public event Action BanksUnloading;

        [Inject]
        public void Construct(RTSCameraController rtsController, AudioService audio)
        {
            _rtsController = rtsController;
            _audio = audio;
        }

        void Awake()
        {
            if (visibilityChecker == null)
                visibilityChecker = GetComponentInChildren<AudioVisibilityChecker>();

            if (settings == null)
            {
                GameLog.Error("AudioZoneManager: AudioZoneSettings is not assigned.");
                enabled = false;
                return;
            }
        }

        void Update()
        {
            if (!enabled || settings == null)
                return;

            _frameCounter++;
            if (_frameCounter < TickFrames)
                return;

            _frameCounter = 0;

            // Пересчёт только у ячеек, у которых менялся состав.
            FlushDirtyCells();

            // Чистка нужна после отвязки постройки, сама по себе она ничего не находит.
            if (_pruneNeeded)
            {
                _pruneNeeded = false;
                PruneEmptyCells();
            }

            UpdateVisibilityBatch();

            // Тотальный слой: полный зум глушит ячейки (выше) и оживляет зоны.
            UpdateMacroZones();
        }

        /// <summary>
        /// Пересчитывает параметры ячеек с изменённым составом. Сдвинулся центроид —
        /// топология считается грязной, видимость на этом тике пересчитается.
        /// </summary>
        private void FlushDirtyCells()
        {
            for (var i = 0; i < _cells.Count; i++)
            {
                var cell = _cells[i];
                if (cell != null && cell.ApplyChanges())
                    _topologyDirty = true;
            }
        }

        // ===== Привязка построек =====

        /// <summary>
        /// Привязать постройку: к ближайшей неполной ячейке в радиусе привязки,
        /// иначе — новая ячейка с этой постройкой. Возвращает ячейку привязки.
        /// </summary>
        public AudioCell AttachSource(BuildingAudioSource source)
        {
            if (settings == null || source == null)
                return null;

            var pos = source.transform.position;
            var radius = settings.AttachRadius;

            AudioCell best = null;
            var bestDist = float.MaxValue;

            for (var i = 0; i < _cells.Count; i++)
            {
                var cell = _cells[i];
                if (cell == null || cell.IsDisposed || cell.IsFull)
                    continue;

                var d = cell.DistanceTo(pos);
                if (d <= radius && d < bestDist)
                {
                    bestDist = d;
                    best = cell;
                }
            }

            var isNew = best == null;
            if (isNew)
            {
                best = new AudioCell(_nextCellId++, settings);
                _cells.Add(best);
            }

            source.Manager = this;
            source.LinkedCell = best;
            best.AddSource(source);

            // Здесь пересчёт нужен сразу: активация ниже опирается на CanSound(),
            // а ончитает по свежему составу.
            best.ApplyChanges();
            _topologyDirty = true;

            // Мгновенная активация: ячейка уже в поле зрения — звук появляется
            // сразу после постройки, без ожидания тика видимости.
            if (best.IsVisible && !best.IsActive)
                best.SetActive(true);

            if (settings.LogZoneActivity)
            {
                GameLog.Info(isNew
                    ? $"AudioZoneManager: NEW cell {best.Id} at {pos} (no cell within {radius:F1} m)."
                    : $"AudioZoneManager: building -> cell {best.Id} ({best.Count}/{best.Capacity}), dist {bestDist:F1} m.");
            }

            return best;
        }

        /// <summary>
        /// Отвязать постройку. Опустевшая ячейка уничтожается — её инстанс
        /// освобождается, звук перестаёт существовать.
        /// </summary>
        public void DetachSource(BuildingAudioSource source)
        {
            var cell = source != null ? source.LinkedCell : null;
            if (cell == null)
                return;

            cell.RemoveSource(source);
            _topologyDirty = true;
            _pruneNeeded = true;

            if (!cell.IsEmpty)
                return;

            source.LinkedCell = null;
            _cells.Remove(cell);
            cell.Dispose();

            if (settings != null && settings.LogZoneActivity)
                GameLog.Info($"AudioZoneManager: cell {cell.Id} emptied and destroyed ({_cells.Count} cells left).");
        }

        /// <summary>
        /// Страховка: удаляет ячейки, которые опустели в обход DetachSource
        /// (уничтоженный объект, смена сцены).
        /// </summary>
        private void PruneEmptyCells()
        {
            for (var i = _cells.Count - 1; i >= 0; i--)
            {
                var cell = _cells[i];
                if (cell == null)
                {
                    _cells.RemoveAt(i);
                    continue;
                }

                if (!cell.IsEmpty)
                    continue;

                cell.Dispose();
                _cells.RemoveAt(i);
                _topologyDirty = true;

                if (settings.LogZoneActivity)
                    GameLog.Info($"AudioZoneManager: pruned empty cell {cell.Id}.");
            }
        }

        /// <summary>
        /// Сбрасывает реестр ячеек: инстансы освобождаются, постройки остаются
        /// жить. Используется hot reload'ом банков.
        /// </summary>
        private void ClearCells()
        {
            for (var i = 0; i < _cells.Count; i++)
                _cells[i]?.Dispose();

            _cells.Clear();
            _nextCellId = 0;
            _topologyDirty = true;

            // Макро-зоны сидят на тех же банках — их инстансы тоже глушим до выгрузки.
            DisposeMacroZones();
        }

#if UNITY_EDITOR
        /// <summary>
        /// Перелинковывает все активные BuildingAudioSource заново — после hot
        /// reload ячеек. Неактивные сами придут через OnEnable.
        /// </summary>
        private void RelinkAllSources()
        {
            var sources = FindObjectsByType<BuildingAudioSource>(FindObjectsInactive.Exclude);
            for (var i = 0; i < sources.Length; i++)
            {
                var source = sources[i];
                // Строгая проверка: исключаем уничтоженные объекты и префабы,
                // чтобы не считать их реальными постройками.
                if (source == null || !source.gameObject.activeInHierarchy)
                    continue;

                AttachSource(source);
            }

            if (settings != null && settings.LogZoneActivity)
                GameLog.Info($"AudioZoneManager: relinked {sources.Length} buildings into {_cells.Count} cells "
                    + $"(capacity {settings.CellCapacity}, attach radius {settings.AttachRadius:F1} m).");
        }
#endif

        /// <summary>
        /// Обновляет видимость ячеек и Distance RTPC (audio LOD). Всё, что зависит
        /// от камеры, считается только когда камера сдвинулась или изменилась
        /// топология (ячейку добавили/убрали/сдвинули центроид). Стоячая камера и
        /// неизменная застройка = ноль обращений в FMOD.
        /// </summary>
        private void UpdateVisibilityBatch()
        {
            if (_cells.Count == 0)
                return;

            var cam = visibilityChecker != null ? visibilityChecker.Camera : Camera.main;
            if (cam == null)
                return;

            var poseChanged = visibilityChecker == null || visibilityChecker.CameraMoved();
            var changed = poseChanged || _topologyDirty;
            _topologyDirty = false;

            if (!changed)
                return;

            if (visibilityChecker != null)
            {
                visibilityChecker.UpdateVisibility(_cells);
                visibilityChecker.ApplyVisibility();
            }

            // Audio LOD активных ячеек + дистанционная смерть: дальше
            // Zone Death Distance инстанс умирает.
            var camPos = cam.transform.position;
            var rtpcName = settings.DistanceRtpcName;
            var rtpcRange = settings.DistanceRtpcRange;
            var deathDist = settings.ZoneDeathDistance;
            var deathHyst = settings.ZoneDeathHysteresis;

            // Доплер пролёта (FlyBy): сглаженная скорость камеры от RTS-контроллера.
            var flyByName = settings.FlyByRtpcName;
            var flyBySpeed = !string.IsNullOrEmpty(flyByName);
            var flyByMax = settings.FlyByMaxSpeed;
            var flyByGate = settings.FlyByGateSpeed;
            var camVel = Vector3.zero;
            if (flyBySpeed && _rtsController != null)
                camVel = _rtsController.Velocity;

            for (var i = 0; i < _cells.Count; i++)
            {
                var cell = _cells[i];
                if (cell == null)
                    continue;

                cell.UpdateDistanceDeath(camPos, deathDist, deathHyst);

                if (cell.IsActive)
                {
                    cell.UpdateDistanceRtpc(camPos, rtpcName, rtpcRange);

                    if (flyBySpeed)
                        cell.UpdateFlyByRtpc(camPos, camVel, flyByName, flyByMax, flyByGate);
                }
            }
        }

        // ===== Макро-зоны (тотальный слой полного зума) =====

        /// <summary>
        /// Тотальный слой города: при полном зуме локальные ячейки молчат
        /// (их заглушил конус выше), вместо них звучат девять макро-зон —
        /// фиксированные квадраты 3×3 поверх всей карты, агрегирующие карточки
        /// своих ячеек. Обычный зум — зоны мертвы, город отдают ячейки, слои
        /// не дублируются. Карточки зон пересчитываются каждый тик (агрегация
        /// дешёвая), но в FMOD уходят только изменившиеся оси — кэш в UpdateRTPC.
        /// </summary>
        private void UpdateMacroZones()
        {
            var fullyZoomed = _rtsController != null && _rtsController.IsFullyZoomedOut;

            if (!fullyZoomed)
            {
                // Полный зум кончился — зоны глушим, сетку держим (позиции стабильны).
                if (_macroZones != null)
                {
                    for (var i = 0; i < _macroZones.Length; i++)
                        _macroZones[i]?.Deactivate();
                }
                return;
            }

            if (_macroZones == null)
                CreateMacroZones();
            if (_macroZones == null)
                return;

            var cam = visibilityChecker != null ? visibilityChecker.Camera : Camera.main;
            var camPos = cam != null ? cam.transform.position : Vector3.zero;

            for (var i = 0; i < _macroZones.Length; i++)
            {
                var zone = _macroZones[i];
                zone.Aggregate(_cells);

                if (zone.HasBuildings)
                {
                    zone.Activate();
                    zone.UpdateDistanceRtpc(camPos, settings.DistanceRtpcName, settings.DistanceRtpcRange);
                }
                else
                {
                    zone.Deactivate();
                }
            }
        }

        /// <summary>
        /// Строит сетку 3×3: квадраты со стороной 2×MaxMapRadius/3 вокруг
        /// MapCenter. Создаётся один раз при первом полном зуме — позиции зон
        /// стабильны всю сессию, меняется только состав.
        /// </summary>
        private void CreateMacroZones()
        {
            if (_rtsController == null)
                return;

            var center = _rtsController.MapCenter;
            var radius = _rtsController.MaxMapRadius;
            var side = radius * 2f / MacroGrid;

            _macroZones = new AudioMacroZone[MacroGrid * MacroGrid];
            var id = 0;
            for (var iz = 0; iz < MacroGrid; iz++)
            {
                for (var ix = 0; ix < MacroGrid; ix++)
                {
                    var min = new Vector2(center.x - radius + ix * side, center.z - radius + iz * side);
                    _macroZones[id] = new AudioMacroZone(id, new Rect(min, new Vector2(side, side)), settings);
                    id++;
                }
            }

            if (settings.LogZoneActivity)
                GameLog.Info($"AudioZoneManager: macro grid {MacroGrid}x{MacroGrid} built: center {center}, radius {radius:F0} m, side {side:F1} m.");
        }

        /// <summary>
        /// Уничтожает макро-зоны вместе с инстансами. Используется выходом из
        /// сцены и hot reload'ом банков — инстансы зон сидят на тех же банках.
        /// </summary>
        private void DisposeMacroZones()
        {
            if (_macroZones == null)
                return;

            for (var i = 0; i < _macroZones.Length; i++)
                _macroZones[i]?.Dispose();

            _macroZones = null;
        }

        void OnDestroy() => ClearCells();

#if UNITY_EDITOR
        /// <summary>
        /// Hot reload: перезагружает набор банков GameWorld, пересобирает
        /// ячейки и перелинковывает постройки — без перезапуска сцены. Правой
        /// кнопкой по заголовку компонента в инспекторе во время Play.
        /// Ветер и звук стройки сидят на тех же банках — их инстансы FMOD оборвёт.
        /// </summary>
        [ContextMenu("Reload FMOD Banks")]
        private void ReloadFmodBanks()
        {
            if (_audio == null)
                return;

            GameLog.Info("AudioZoneManager: hot reload banks started.");

            // Случайные городские звуки лежат в том же банке — их инстансы
            // тоже сошлются на выгружаемые ивенты. Глушим их до выгрузки.
            BanksUnloading?.Invoke();

            // Глушим все ячейки до выгрузки банков (инстансы ссылаются на ивенты).
            ClearCells();

            _audio.Banks.ReloadInEditor(_audio.Catalog.GameWorld);

            // Пересобираем ячейки из стоящих построек.
            RelinkAllSources();

            GameLog.Info("AudioZoneManager: hot reload banks done.");
        }
#endif

        // ===== Debug Gizmos =====

        /// <summary>Показывать гизмо ячеек (рисуются всегда, не только при выделении).</summary>
        [Header("Debug")]
        [SerializeField] bool showGizmos = true;

        void OnDrawGizmos()
        {
            if (!showGizmos || settings == null)
                return;

            for (var i = 0; i < _cells.Count; i++)
            {
                _cells[i]?.OnDrawGizmos(settings);
            }

            if (_macroZones != null)
            {
                for (var i = 0; i < _macroZones.Length; i++)
                    _macroZones[i]?.OnDrawGizmos(settings);
            }
        }
    }
}

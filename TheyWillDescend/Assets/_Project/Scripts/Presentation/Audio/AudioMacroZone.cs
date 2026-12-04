using System.Collections.Generic;
using FMOD.Studio;
using UnityEngine;
using TheyWillDescend.Presentation.City;

namespace TheyWillDescend.Presentation.Audio
{
    /// <summary>
    /// Макро-зона: один из девяти квадратов сетки 3×3 поверх всей карты.
    /// Тотальный слой города для полного зума: локальные ячейки при полном
    /// зуме молчат (их глушит конус), зоны агрегируют карточки своих ячеек
    /// и играют общий амбиент части города. Один FMOD Instance на зону, тот же
    /// ивент, что у ячеек — дальние от слушателя зоны FMOD сам кладёт в ветку
    /// LQ (автоматический Distance). При обычном зуме зоны мертвы: город
    /// отдают ячейки, слои не дублируются.
    /// </summary>
    public sealed class AudioMacroZone
    {
        /// <summary>Сквозной id зоны (0..8) — для логов и подписей в гизмо.</summary>
        public int Id { get; }

        /// <summary>Границы квадрата зоны в плоскости XZ (Rect: x/z — min, ширина/высота — стороны).</summary>
        public Rect XzBounds { get; }

        /// <summary>Центр квадрата: позиция инстанса, пока в зоне нет построек.</summary>
        public Vector3 Center { get; }

        /// <summary>FMOD Instance зоны.</summary>
        public EventInstance Instance { get; private set; }

        /// <summary>Зона звучит (инстанс жив).</summary>
        public bool IsActive { get; private set; }

        /// <summary>Зона уничтожена — ссылки на неё больше не валидны.</summary>
        public bool IsDisposed { get; private set; }

        /// <summary>Позиция инстанса: центроид ячеек зоны, взвешенный по готовым постройкам.</summary>
        public Vector3 WorldPosition { get; private set; }

        // ===== Карточка зоны (агрегат карточек ячеек) =====

        /// <summary>Есть ли готовые жилые постройки (RTPC IF_VILLAGE_SECTORE).</summary>
        public float VillageFlag { get; private set; }

        /// <summary>Плотность жилой застройки зоны (RTPC VILLAGE_DESTINY), пропорционально миксу, потолок Capacity.</summary>
        public float VillageDensity { get; private set; }

        /// <summary>Есть ли готовая индустриальная постройка (RTPC IF_FACTORY_SECTORE).</summary>
        public float FactoryFlag { get; private set; }

        /// <summary>Плотность индустриального класса (RTPC FACTORY_DESTINY).</summary>
        public float FactoryDensity { get; private set; }

        /// <summary>Есть ли готовая продовольственная постройка (RTPC IF_CULTURE_SECTORE).</summary>
        public float CultureFlag { get; private set; }

        /// <summary>Плотность продовольственного класса (RTPC CULTURE_DESTINY).</summary>
        public float CultureDensity { get; private set; }

        /// <summary>Есть ли готовая научная постройка (RTPC IF_ENERGY_SECTORE).</summary>
        public float EnergyFlag { get; private set; }

        /// <summary>Плотность научного класса (RTPC ENERGY_DESTINY).</summary>
        public float EnergyDensity { get; private set; }

        /// <summary>Число готовых построек в зоне (до пропорционального сжатия) — для гизмо и логов.</summary>
        public int CompletedTotal { get; private set; }

        /// <summary>Настройки аудио-зон.</summary>
        private readonly AudioZoneSettings _settings;

        // ===== Guard отправки в FMOD =====
        // Значения, реально отправленные в последний раз. Карточка зоны
        // пересчитывается каждый тик полного зума, но в FMOD уходит только
        // изменившееся — та же дисциплина, что у AudioCell.

        private float _sentVillageFlag = -1f;
        private float _sentVillageDensity = -1f;
        private float _sentFactoryFlag = -1f;
        private float _sentFactoryDensity = -1f;
        private float _sentCultureFlag = -1f;
        private float _sentCultureDensity = -1f;
        private float _sentEnergyFlag = -1f;
        private float _sentEnergyDensity = -1f;
        private float _sentDistance = -1f;

        /// <summary>Позиция, ушедшая в 3D-атрибуты (центроид сдвигается только с составом ячеек).</summary>
        private Vector3 _sentPosition;

        public AudioMacroZone(int id, Rect xzBounds, AudioZoneSettings settings)
        {
            Id = id;
            XzBounds = xzBounds;
            _settings = settings;
            Center = new Vector3(xzBounds.center.x, 0f, xzBounds.center.y);
            WorldPosition = Center;
        }

        /// <summary>Есть ли в зоне готовые постройки — может ли она звучать.</summary>
        public bool HasBuildings => CompletedTotal > 0;

        /// <summary>
        /// Пересобирает карточку зоны по живым ячейкам: суммирует плотности
        /// классов всех ячеек в квадрате (у ячейки плотность = число её готовых
        /// построек класса). Если сумма переливает Capacity, карточка сжимается
        /// ПРОПОРЦИОНАЛЬНО: 60% жилых + 40% заводов остаются 60/40, просто в
        /// масштабе Capacity — микс классов не теряется, а значения остаются
        /// в диапазоне дискретных параметров FMOD. Центроид — среднее центроидов
        /// ячеек, взвешенное по готовым постройкам.
        /// </summary>
        public void Aggregate(IReadOnlyList<AudioCell> cells)
        {
            if (IsDisposed || cells == null)
                return;

            var village = 0f;
            var factory = 0f;
            var culture = 0f;
            var energy = 0f;
            var posSum = Vector3.zero;
            var weight = 0;

            for (var i = 0; i < cells.Count; i++)
            {
                var cell = cells[i];
                if (cell == null || cell.IsDisposed || cell.CompletedCount == 0)
                    continue;

                var p = cell.WorldPosition;
                if (!XzBounds.Contains(new Vector2(p.x, p.z)))
                    continue;

                village += cell.VillageDensity;
                factory += cell.FactoryDensity;
                culture += cell.CultureDensity;
                energy += cell.EnergyDensity;
                posSum += p * cell.CompletedCount;
                weight += cell.CompletedCount;
            }

            var total = village + factory + culture + energy;
            var capacity = _settings.CellCapacity;
            if (total > capacity && total > 0f)
            {
                var scale = capacity / total;
                village *= scale;
                factory *= scale;
                culture *= scale;
                energy *= scale;
            }

            VillageFlag = village > 0f ? 1f : 0f;
            VillageDensity = village;
            FactoryFlag = factory > 0f ? 1f : 0f;
            FactoryDensity = factory;
            CultureFlag = culture > 0f ? 1f : 0f;
            CultureDensity = culture;
            EnergyFlag = energy > 0f ? 1f : 0f;
            EnergyDensity = energy;
            CompletedTotal = Mathf.RoundToInt(total);

            WorldPosition = weight > 0 ? posSum / weight : Center;
        }

        /// <summary>
        /// Оживляет зону и применяет карточку. Уже живой зоне обновляет
        /// параметры (карточка пересчитывается каждый тик, кэш не пускает
        /// повторы в FMOD) и 3D-атрибуты при сдвиге центроида.
        /// </summary>
        public void Activate()
        {
            if (IsDisposed || !HasBuildings)
                return;

            if (!IsActive)
            {
                CreateInstance();
                if (!IsActive)
                    return;
            }
            else if (WorldPosition != _sentPosition)
            {
                Update3DAttributes();
            }

            UpdateRTPC();
        }

        /// <summary>Глушит зону: стоп с фейдом + release, звук перестаёт существовать.</summary>
        public void Deactivate()
        {
            if (!Instance.isValid())
            {
                IsActive = false;
                return;
            }

            Instance.stop(FMOD.Studio.STOP_MODE.ALLOWFADEOUT);
            Instance.release();
            Instance = default;
            IsActive = false;
        }

        /// <summary>Создаёт FMOD Instance зоны (тот же ивент, что у ячеек).</summary>
        void CreateInstance()
        {
            if (AudioService.Current == null || !AudioService.Current.WorldBanksLoaded)
                return;

            try
            {
                Instance = FMODUnity.RuntimeManager.CreateInstance(_settings.EventReference);

                if (Instance.isValid())
                {
                    // Новый инстанс ничего не получал — guard сбрасываем, чтобы
                    // первая отправка параметров состоялась гарантированно.
                    _sentVillageFlag = -1f;
                    _sentVillageDensity = -1f;
                    _sentFactoryFlag = -1f;
                    _sentFactoryDensity = -1f;
                    _sentCultureFlag = -1f;
                    _sentCultureDensity = -1f;
                    _sentEnergyFlag = -1f;
                    _sentEnergyDensity = -1f;
                    _sentDistance = -1f;

                    Update3DAttributes();
                    Instance.start();
                    IsActive = true;

                    if (_settings.LogZoneActivity)
                        Debug.Log($"[AudioMacroZone] ACTIVATED: zone {Id} at {WorldPosition}, buildings {CompletedTotal}");
                }
                else if (!s_logCreated)
                {
                    s_logCreated = true;
                    Debug.LogWarning($"[AudioMacroZone] event {_settings.EventReference} not found. Assign it in AudioZoneSettings; its bank belongs to the GameWorld set.");
                }
            }
            catch (System.Exception e)
            {
                if (!s_logCreated)
                {
                    s_logCreated = true;
                    Debug.LogWarning($"[AudioMacroZone] failed to create instance: {e.Message}");
                }
            }
        }

        static bool s_logCreated;

        /// <summary>Обновляет 3D-атрибуты инстанса (позиция = центроид зоны, скорость = 0).</summary>
        void Update3DAttributes()
        {
            if (!Instance.isValid())
                return;

            var attributes = new FMOD.ATTRIBUTES_3D
            {
                position = new FMOD.VECTOR { x = WorldPosition.x, y = WorldPosition.y, z = WorldPosition.z },
                velocity = new FMOD.VECTOR { x = 0f, y = 0f, z = 0f },
                forward = new FMOD.VECTOR { x = 0f, y = 0f, z = 1f },
                up = new FMOD.VECTOR { x = 0f, y = 1f, z = 0f }
            };

            Instance.set3DAttributes(attributes);
            _sentPosition = WorldPosition;
        }

        /// <summary>
        /// Применяет карточку зоны к инстансу — ЕДИНСТВЕННЫЙ писатель параметров
        /// состава (принцип единого артикулятора, тот же, что у AudioCell).
        /// Восемь осей: 4 флага IF_*_SECTORE + 4 плотности *_DESTINY, каждая со
        /// своим кэшем — повторные значения в FMOD не уходят. STRESS здесь НЕ
        /// живёт: он глобальный, ставится мимо зон.
        /// </summary>
        public void UpdateRTPC()
        {
            if (!Instance.isValid())
                return;

            ApplyAxis(ref _sentVillageFlag, "IF_VILLAGE_SECTORE", VillageFlag);
            ApplyAxis(ref _sentVillageDensity, "VILLAGE_DESTINY", VillageDensity);
            ApplyAxis(ref _sentFactoryFlag, "IF_FACTORY_SECTORE", FactoryFlag);
            ApplyAxis(ref _sentFactoryDensity, "FACTORY_DESTINY", FactoryDensity);
            ApplyAxis(ref _sentCultureFlag, "IF_CULTURE_SECTORE", CultureFlag);
            ApplyAxis(ref _sentCultureDensity, "CULTURE_DESTINY", CultureDensity);
            ApplyAxis(ref _sentEnergyFlag, "IF_ENERGY_SECTORE", EnergyFlag);
            ApplyAxis(ref _sentEnergyDensity, "ENERGY_DESTINY", EnergyDensity);
        }

        /// <summary>Ставит одну ось карточки, только если значение изменилось.</summary>
        void ApplyAxis(ref float sent, string parameter, float value)
        {
            if (sent == value)
                return;

            Instance.setParameterByName(parameter, value);
            sent = value;
        }

        /// <summary>
        /// Обновляет Distance-параметр — как у ячеек: дистанция от камеры до
        /// центроида зоны, нормализованная в 0–100. Зона при полном зуме всегда
        /// далеко от слушателя, FMOD сам уводит её в LQ-ветку ивента.
        /// </summary>
        public void UpdateDistanceRtpc(Vector3 cameraPosition, string rtpcName, float range)
        {
            if (!Instance.isValid() || string.IsNullOrEmpty(rtpcName))
                return;

            var dist = Vector3.Distance(cameraPosition, WorldPosition);
            var normalized = range > 0f ? dist / range * 100f : 0f;
            normalized = Mathf.Clamp(normalized, 0f, 100f);

            if (_sentDistance == normalized)
                return;

            Instance.setParameterByName(rtpcName, normalized);
            _sentDistance = normalized;
        }

        /// <summary>Освобождает все ресурсы. Зона помечается мёртвой.</summary>
        public void Dispose()
        {
            Deactivate();
            IsDisposed = true;
        }

        // ===== Gizmos =====

        /// <summary>Буферы одного прямоугольника зоны.</summary>
        static readonly Vector3[] s_rectBuf = new Vector3[5];

        /// <summary>
        /// Гизмо зоны: квадрат сетки (живая — яркая, пустая — тусклая), маркер
        /// центроида и подпись с составом.
        /// </summary>
        public void OnDrawGizmos(AudioZoneSettings settings)
        {
            const float y = 0.15f;
            var min = XzBounds.min;
            var size = XzBounds.size;
            var max = min + size;

            s_rectBuf[0] = new Vector3(min.x, y, min.y);
            s_rectBuf[1] = new Vector3(max.x, y, min.y);
            s_rectBuf[2] = new Vector3(max.x, y, max.y);
            s_rectBuf[3] = new Vector3(min.x, y, max.y);
            s_rectBuf[4] = s_rectBuf[0];

            Gizmos.color = IsActive
                ? new Color(0.2f, 0.8f, 1f, 0.85f)
                : new Color(0.5f, 0.5f, 0.55f, 0.22f);
            for (var i = 1; i < s_rectBuf.Length; i++)
                Gizmos.DrawLine(s_rectBuf[i - 1], s_rectBuf[i]);

            if (!IsActive)
                return;

            Gizmos.color = Color.cyan;
            Gizmos.DrawWireSphere(WorldPosition + Vector3.up * 0.6f, 0.5f);

#if UNITY_EDITOR
            if (settings.ShowZoneLabels)
                DrawLabel();
#endif
        }

#if UNITY_EDITOR
        /// <summary>Подпись зоны: состав карточки и состояние.</summary>
        void DrawLabel()
        {
            if (!Application.isPlaying)
                return;

            var text = $"Z{Id}  PLAY  b={CompletedTotal}  V={VillageDensity:0.#} F={FactoryDensity:0.#} C={CultureDensity:0.#} E={EnergyDensity:0.#}";
            UnityEditor.Handles.Label(WorldPosition + Vector3.up * 3.6f, text, LabelStyle());
        }

        /// <summary>Кэш стиля подписи зоны.</summary>
        static GUIStyle s_labelStyle;

        static GUIStyle LabelStyle()
        {
            if (s_labelStyle == null)
            {
                s_labelStyle = new GUIStyle(UnityEditor.EditorStyles.label)
                {
                    fontSize = 11,
                    alignment = TextAnchor.MiddleCenter,
                    wordWrap = false,
                };
                s_labelStyle.normal.textColor = new Color(0.2f, 0.8f, 1f, 0.95f);
            }

            return s_labelStyle;
        }
#endif
    }
}

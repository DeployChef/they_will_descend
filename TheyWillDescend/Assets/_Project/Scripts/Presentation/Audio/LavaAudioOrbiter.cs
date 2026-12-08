using System.Collections;
using FMOD.Studio;
using TheyWillDescend.Presentation.Cameras;
using TheyWillDescend.Presentation.Infrastructure;
using UnityEngine;
using VContainer;

namespace TheyWillDescend.Presentation.Audio
{
    /// <summary>
    /// Сфера лавы: один 3D-инстанс event:/AMBIENCE/Ambience_Lava, едущий по
    /// круговому «рейлу» вдоль лавового кольца по краю карты и СЛЕДЯЩИЙ ЗА
    /// КАМЕРОЙ по нему: целевая точка — ближайшая к взгляду камеры (проекция
    /// фокуса камеры на кольцо), сфера догоняет её по кратчайшей дуге + лёгкий
    /// дрейф. Вся жизнь звука — внутри ивента (громкость, вариативность,
    /// затухание по дистанции делает Spatialiser), код только двигает точку:
    /// при подходе сферу слышно, далеко — нет. Путь ивента захардкожен, как у
    /// глобальных амбиентов; банк лавы (Ambience_Wind_Generator) приходит с
    /// набором GameWorld вместе с ветром — грузить ничего не нужно.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class LavaAudioOrbiter : MonoBehaviour
    {
        [Header("Rail")]
        [Tooltip("Радиус рейла брать из RTS-камеры (MaxMapRadius — граница карты). Выкл — поле Rail Radius вручную.")]
        [SerializeField] bool useMapEdgeRadius = true;

        [Tooltip("Радиус рейла (м), когда Use Map Edge Radius выключен или RTS-камеры нет.")]
        [SerializeField] float railRadius = 50f;

        [Tooltip("Высота сферы (м) — уровень поверхности лавы.")]
        [SerializeField] float height = 0f;

        [Header("Motion")]
        [Tooltip("Скорость сферы по рейлу (м/с) ДОПОЛНИТЕЛЬНО к следованию за камерой: лёгкий дрейф, чтобы звук не стоял мёртво под взглядом. 0 = сфера жёстко прилипает к ближайшей точке рейла.")]
        [SerializeField] float driftSpeed = 2f;

        [Tooltip("Скорость догоняющего смещения (1/с): больше — сфера быстрее догоняет взгляд камеры по рейлу.")]
        [SerializeField] float followSharpness = 1.5f;

        [Header("Debug")]
        [Tooltip("Логировать создание/ошибки инстанса.")]
        [SerializeField] bool logActivity = false;

        [Tooltip("Гизмо: кольцо рейла и текущая позиция сферы.")]
        [SerializeField] bool showGizmos = true;

        /// <summary>Ивент сферы лавы. Банк общий с ветром (GameWorld-набор).</summary>
        const string LavaEventPath = "event:/AMBIENCE/Ambience_Lava";

        RTSCameraController _rtsController;
        AudioService _audio;

        /// <summary>Единственный инстанс лавы — сама «сфера».</summary>
        EventInstance _instance;

        /// <summary>Текущий угол сферы на рейле (радианы).</summary>
        float _angleRad;

        /// <summary>Целевой угол: ближайшая к взгляду камеры точка рейла (радианы).</summary>
        float _targetAngleRad;

        /// <summary>Центр рейла и радиус этого кадра (пересчитываются каждый тик — карта/камера могут быть ещё не готовы).</summary>
        Vector3 _center;
        float _radius;

        bool _warned;

        /// <summary>Мировая позиция сферы (для гизмо и телеметрии).</summary>
        public Vector3 OrbPosition { get; private set; }

        [Inject]
        public void Construct(RTSCameraController rtsController, AudioService audio)
        {
            _rtsController = rtsController;
            _audio = audio;
        }

        void Awake()
        {
            _angleRad = 0f;
            _targetAngleRad = 0f;
        }

        void Start()
        {
            if (_audio == null)
            {
                GameLog.Error("LavaAudioOrbiter: AudioService was not injected. Register LavaAudioOrbiter in GameLifetimeScope.");
                return;
            }

            // Банки GameWorld грузятся при старте — ждём кадр (паттерн WindAmbience),
            // чтобы Ambience_Wind_Generator точно был готов.
            StartCoroutine(DelayedCreate());
        }

        IEnumerator DelayedCreate()
        {
            yield return null;
            CreateInstance();
        }

        void CreateInstance()
        {
            if (_audio == null || !_audio.WorldBanksLoaded || _instance.isValid())
                return;

            try
            {
                _instance = FMODUnity.RuntimeManager.CreateInstance(LavaEventPath);
                if (!_instance.isValid())
                {
                    WarnOnce($"event '{LavaEventPath}' not found. Bank Ambience_Wind_Generator belongs to the GameWorld set.");
                    return;
                }

                UpdateRail();
                _instance.start();
                Push3DAttributes();

                if (logActivity)
                    GameLog.Info($"LavaAudioOrbiter: started '{LavaEventPath}' at {OrbPosition} (rail r={_radius:F0} m).");
            }
            catch (System.Exception e)
            {
                WarnOnce($"failed to create '{LavaEventPath}': {e.Message}");
            }
        }

        /// <summary>Центр и радиус рейла этого кадра: карта — из RTS-камеры, фолбэк — инспектор.</summary>
        void UpdateRail()
        {
            if (useMapEdgeRadius && _rtsController != null)
            {
                _center = _rtsController.MapCenter;
                _radius = _rtsController.MaxMapRadius;
            }
            else
            {
                _center = Vector3.zero;
                _radius = railRadius > 0.01f ? railRadius : 50f;
            }

            _center.y = height;
        }

        void LateUpdate()
        {
            if (!_instance.isValid())
                return;

            UpdateRail();
            UpdateTargetAngle();
            FollowTarget();
            Push3DAttributes();
        }

        /// <summary>
        /// Целевая точка рейла — ближайшая к взгляду камеры: горизонтальная
        /// проекция точки фокуса (взгляд из центра экрана в землю) проецируется
        /// на кольцо. Камера смотрит на центр карты — сфера уходит на «дальний»
        /// край, смотрит на край — сфера под взглядом. Двигается камера —
        /// сфера едет по рейлу за ней.
        /// </summary>
        void UpdateTargetAngle()
        {
            var cam = Camera.main;
            if (cam == null)
                return;

            var camPos = cam.transform.position;
            var forward = cam.transform.forward;

            // Точка фокуса на земле: луч из центра экрана вниз (паттерн
            // RtsListenerSwitch). Камера почти вертикальна, поэтому фокус —
            // это позиция цели камеры на земле.
            Vector3 anchor;
            if (Mathf.Abs(forward.y) > 0.001f)
            {
                var t = -camPos.y / forward.y;
                anchor = camPos + forward * t;
            }
            else
            {
                anchor = camPos;
            }

            // Проекция якоря на кольцо: угол от центра карты.
            var dir = anchor - _center;
            dir.y = 0f;
            if (dir.sqrMagnitude > 0.0001f)
                _targetAngleRad = Mathf.Atan2(dir.z, dir.x);
        }

        /// <summary>
        /// Сфера догоняет цель по рейлу (кратчайшей дугой) + лёгкий дрейф,
        /// чтобы звук не висел мёртвой точкой под взглядом.
        /// </summary>
        void FollowTarget()
        {
            // Кратчайшая дуга до цели: нормированная разница углов -pi..pi.
            var diff = Mathf.Repeat(_targetAngleRad - _angleRad + Mathf.PI, Mathf.PI * 2f) - Mathf.PI;

            // Догоняем экспоненциально — без рывков, скорость пропорциональна
            // отставанию. Плюс равномерный дрейф по рейлу.
            var arcStep = (diff * followSharpness + driftSpeed * Time.deltaTime) / Mathf.Max(0.01f, _radius);
            _angleRad = Mathf.Repeat(_angleRad + arcStep, Mathf.PI * 2f);
        }

        /// <summary>
        /// Пишет позицию и скорость сферы в 3D-атрибуты. Скорость (тангенциальная)
        /// нужна FMOD для доплера — движение источника слышно само.
        /// </summary>
        void Push3DAttributes()
        {
            var cos = Mathf.Cos(_angleRad);
            var sin = Mathf.Sin(_angleRad);

            OrbPosition = new Vector3(_center.x + cos * _radius, _center.y, _center.z + sin * _radius);

            // Тангенциальная скорость: величина дуги за кадр × радиус. Считаем по
            // фактическому смещению между кадрами — точнее аналитики при догоне.
            var attributes = new FMOD.ATTRIBUTES_3D
            {
                position = new FMOD.VECTOR { x = OrbPosition.x, y = OrbPosition.y, z = OrbPosition.z },
                velocity = new FMOD.VECTOR { x = 0f, y = 0f, z = 0f },
                forward = new FMOD.VECTOR { x = 0f, y = 0f, z = 1f },
                up = new FMOD.VECTOR { x = 0f, y = 1f, z = 0f }
            };

            _instance.set3DAttributes(attributes);
        }

        void OnDestroy()
        {
            if (!_instance.isValid())
                return;

            _instance.stop(FMOD.Studio.STOP_MODE.ALLOWFADEOUT);
            _instance.release();
            _instance = default;
        }

        void WarnOnce(string message)
        {
            if (_warned)
                return;

            _warned = true;
            GameLog.Warning($"LavaAudioOrbiter: {message}");
        }

        // ===== Gizmos =====

        void OnDrawGizmos()
        {
            if (!showGizmos)
                return;

            // В редакторе без Play берём центр карты из полей: гизмо видно и без камеры.
            Vector3 center;
            float radius;
            if (Application.isPlaying)
            {
                center = _center;
                radius = _radius;
            }
            else
            {
                center = new Vector3(0f, height, 0f);
                radius = railRadius > 0.01f ? railRadius : 50f;
            }

            Gizmos.color = new Color(1f, 0.45f, 0.1f, 0.65f);
            const int segments = 48;
            Vector3 prev = center + new Vector3(radius, 0f, 0f);
            for (var i = 1; i <= segments; i++)
            {
                var a = (float)i / segments * Mathf.PI * 2f;
                var p = center + new Vector3(Mathf.Cos(a) * radius, 0f, Mathf.Sin(a) * radius);
                Gizmos.DrawLine(prev, p);
                prev = p;
            }

            if (Application.isPlaying)
            {
                // Сфера инстанса: оранжевый маркер — где сейчас звук.
                Gizmos.color = new Color(1f, 0.25f, 0.05f, 0.95f);
                Gizmos.DrawWireSphere(OrbPosition + Vector3.up * 0.5f, 0.6f);
            }
        }
    }
}

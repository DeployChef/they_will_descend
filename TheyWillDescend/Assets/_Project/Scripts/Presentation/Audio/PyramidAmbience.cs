using System.Collections;
using FMOD.Studio;
using TheyWillDescend.Presentation.City;
using TheyWillDescend.Presentation.Infrastructure;
using UnityEngine;
using VContainer;

namespace TheyWillDescend.Presentation.Audio
{
    /// <summary>
    /// Амбиент пирамиды: один вечный 3D-инстанс event:/AMBIENCE/TOWN_DESTINY/
    /// Ambience _Pyramid, стоящий на пирамиде (Headquarters). Вся жизнь звука —
    /// внутри ивента: слышимость и громкость делают автоматические параметры
    /// (Distance/Elevation), код только ставит точку. Путь ивента захардкожен,
    /// как у глобальных амбиентов; банк Ambience_Town приходит с набором
    /// GameWorld — грузить ничего не нужно.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class PyramidAmbience : MonoBehaviour
    {
        [Header("Debug")]
        [Tooltip("Логировать создание/ошибки инстанса.")]
        [SerializeField] bool logActivity = false;

        [Tooltip("Гизмо: маркер инстанса над пирамидой.")]
        [SerializeField] bool showGizmos = true;

        /// <summary>Ивент амбиента пирамиды. Банк общий с городом (GameWorld-набор).</summary>
        const string PyramidEventPath = "event:/AMBIENCE/TOWN_DESTINY/Ambience _Pyramid";

        AudioService _audio;

        /// <summary>Единственный инстанс амбиента пирамиды.</summary>
        EventInstance _instance;

        /// <summary>Пирамида (Headquarters) — якорь позиции. Лениво, кросс-сценно.</summary>
        PyramidView _pyramid;

        /// <summary>Позиция инстанса, ушедшая в 3D-атрибуты (пишем только при сдвиге).</summary>
        Vector3 _sentPosition;

        bool _warned;

        [Inject]
        public void Construct(AudioService audio)
        {
            _audio = audio;
        }

        void Start()
        {
            if (_audio == null)
            {
                GameLog.Error("PyramidAmbience: AudioService was not injected. Register PyramidAmbience in GameLifetimeScope.");
                return;
            }

            // Банки GameWorld грузятся при старте — ждём кадр (паттерн WindAmbience),
            // чтобы Ambience_Town точно был готов.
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
                _instance = FMODUnity.RuntimeManager.CreateInstance(PyramidEventPath);
                if (!_instance.isValid())
                {
                    WarnOnce($"event '{PyramidEventPath}' not found. Bank Ambience_Town belongs to the GameWorld set.");
                    return;
                }

                UpdateAttributes(force: true);
                _instance.start();

                if (logActivity)
                    GameLog.Info($"PyramidAmbience: started '{PyramidEventPath}' at {_sentPosition}.");
            }
            catch (System.Exception e)
            {
                WarnOnce($"failed to create '{PyramidEventPath}': {e.Message}");
            }
        }

        void LateUpdate()
        {
            if (!_instance.isValid())
                return;

            UpdateAttributes(force: false);
        }

        /// <summary>
        /// Пишет позицию пирамиды в 3D-атрибуты. Пирамида статична — в FMOD уходит
        /// только реальный сдвиг якоря (обычно никогда). Пирамида ищется лениво:
        /// сцены грузятся additive, она может появиться позже компонента.
        /// </summary>
        void UpdateAttributes(bool force)
        {
            if (_pyramid == null)
                _pyramid = FindAnyObjectByType<PyramidView>();

            // Фолбэк — центр карты: пирамида стоит в нуле (см. вики 06).
            var pos = _pyramid != null ? _pyramid.transform.position : Vector3.zero;

            if (!force && pos == _sentPosition)
                return;

            var attributes = new FMOD.ATTRIBUTES_3D
            {
                position = new FMOD.VECTOR { x = pos.x, y = pos.y, z = pos.z },
                velocity = new FMOD.VECTOR { x = 0f, y = 0f, z = 0f },
                forward = new FMOD.VECTOR { x = 0f, y = 0f, z = 1f },
                up = new FMOD.VECTOR { x = 0f, y = 1f, z = 0f }
            };

            _instance.set3DAttributes(attributes);
            _sentPosition = pos;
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
            GameLog.Warning($"PyramidAmbience: {message}");
        }

        // ===== Gizmos =====

        void OnDrawGizmos()
        {
            if (!showGizmos || !Application.isPlaying)
                return;

            // Голубой маркер — где стоит инстанс амбиента пирамиды.
            Gizmos.color = new Color(0.15f, 0.75f, 1f, 0.9f);
            Gizmos.DrawWireSphere(_sentPosition + Vector3.up * 0.8f, 0.5f);
        }
    }
}

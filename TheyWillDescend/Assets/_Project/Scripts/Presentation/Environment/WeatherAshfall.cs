using TheyWillDescend.Presentation.Cameras;
using UnityEngine;
using UnityEngine.VFX;

namespace TheyWillDescend.Presentation.Environment
{
    [DefaultExecutionOrder(200)]
    [DisallowMultipleComponent, RequireComponent(typeof(VisualEffect))]
    public sealed class WeatherAshfall : MonoBehaviour
    {
        private static readonly int SpawnRateId = Shader.PropertyToID("AshSpawnRate");
        private static readonly int SizeMinId = Shader.PropertyToID("AshSizeMin");
        private static readonly int SizeMaxId = Shader.PropertyToID("AshSizeMax");
        private static readonly int VelocityMinId = Shader.PropertyToID("AshVelocityMin_vector");
        private static readonly int VelocityMaxId = Shader.PropertyToID("AshVelocityMax_vector");
        private static readonly int AirVelocityId = Shader.PropertyToID("AshAirVelocity_vector");
        private static readonly int ColorId = Shader.PropertyToID("AshColor");
        private static readonly int MenuVisibilityId = Shader.PropertyToID("AshMenuVisibility");

        [SerializeField, Min(0f)] private float flakesPerSecond = 600f;
        [SerializeField, Tooltip("Minimum and maximum particle size in world units.")]
        private Vector2 flakeSize = new(0.085f, 0.18f);
        [SerializeField, Tooltip("Minimum and maximum initial downward speed in world units per second.")]
        private Vector2 settlingSpeed = new(0.55f, 2.1f);
        [SerializeField, Min(0f)] private float driftSpeed = 2.4f;

        [Header("Menu foreground")]
        [SerializeField] private VisualEffect menuForeground;
        [SerializeField, Min(1f)] private float menuDistanceFromCamera = 19f;
        [SerializeField, Min(0f)] private float menuFlakesPerSecond = 85f;
        [SerializeField] private Vector2 menuFlakeSize = new(0.045f, 0.13f);
        [SerializeField] private Vector2 menuSettlingSpeed = new(0.55f, 1.8f);

        private VisualEffect _effect;
        private Camera _outputCamera;
        private float _intensity;
        private Vector2 _weatherWind;
        private bool _settingsChanged;

        private void OnValidate() => _settingsChanged = true;

        private void Update()
        {
            if (_settingsChanged && _effect != null)
                Apply(_intensity, _weatherWind);
        }

        private void LateUpdate()
        {
            if (menuForeground == null)
                return;

            var cameraSwitch = PauseCameraSwitch.Current;
            float blend = cameraSwitch != null ? cameraSwitch.MenuBlendProgress : 0f;
            float visibility = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.15f, 0.85f, blend));
            if (visibility <= 0f)
            {
                DisableMenuForeground();
                return;
            }

            float spawnRate = menuFlakesPerSecond * _intensity * visibility;
            bool foregroundActive = menuForeground.gameObject.activeSelf;
            if (!foregroundActive && spawnRate <= 0f)
                return;

            if (_outputCamera == null || !_outputCamera.isActiveAndEnabled)
                _outputCamera = Camera.main;

            if (_outputCamera == null)
            {
                DisableMenuForeground();
                return;
            }

            var cameraTransform = _outputCamera.transform;
            menuForeground.transform.SetPositionAndRotation(
                cameraTransform.position + cameraTransform.forward * menuDistanceFromCamera,
                cameraTransform.rotation);
            menuForeground.SetFloat(MenuVisibilityId, visibility);
            menuForeground.SetFloat(SpawnRateId, spawnRate);

            if (!foregroundActive)
            {
                if (_effect != null && _effect.HasGradient(ColorId))
                    menuForeground.SetGradient(ColorId, _effect.GetGradient(ColorId));

                ApplyParticleSettings(menuForeground, menuFlakeSize, menuSettlingSpeed, _weatherWind * driftSpeed);
                menuForeground.gameObject.SetActive(true);
            }
        }

        private void OnDisable() => DisableMenuForeground();

        internal void Apply(float intensity, Vector2 weatherWind)
        {
            _intensity = intensity;
            _weatherWind = weatherWind;
            _settingsChanged = false;

            float spawnRate = flakesPerSecond * intensity;
            bool canEmitInMenu = menuForeground != null && menuFlakesPerSecond * intensity > 0f;
            if (spawnRate <= 0f && !canEmitInMenu && !gameObject.activeSelf)
                return;

            if (_effect == null)
                _effect = GetComponent<VisualEffect>();

            Vector2 drift = weatherWind * driftSpeed;
            _effect.SetFloat(SpawnRateId, spawnRate);
            ApplyParticleSettings(_effect, flakeSize, settlingSpeed, drift);

            if (menuForeground != null && menuForeground.gameObject.activeSelf)
                ApplyParticleSettings(menuForeground, menuFlakeSize, menuSettlingSpeed, drift);

            if (!gameObject.activeSelf)
                gameObject.SetActive(true);
        }

        private static void ApplyParticleSettings(VisualEffect effect, Vector2 size, Vector2 speed, Vector2 drift)
        {
            float slowest = Mathf.Max(0f, speed.x);
            float fastest = Mathf.Max(slowest, speed.y);
            float smallest = Mathf.Max(0f, size.x);

            effect.SetFloat(SizeMinId, smallest);
            effect.SetFloat(SizeMaxId, Mathf.Max(smallest, size.y));
            effect.SetVector3(VelocityMinId, new Vector3(drift.x * 0.35f - 0.4f, -fastest, drift.y * 0.35f - 0.4f));
            effect.SetVector3(VelocityMaxId, new Vector3(drift.x * 0.35f + 0.4f, -slowest, drift.y * 0.35f + 0.4f));
            effect.SetVector3(AirVelocityId, new Vector3(drift.x, -(slowest + fastest) * 0.5f, drift.y));
        }

        internal void StopWhenFinished()
        {
            if (gameObject.activeSelf && !HasVisibleParticles(_effect) && !HasVisibleParticles(menuForeground))
                Stop();
        }

        private static bool HasVisibleParticles(VisualEffect effect) =>
            effect != null && effect.isActiveAndEnabled && !effect.culled && effect.aliveParticleCount > 0;

        private void DisableMenuForeground()
        {
            if (menuForeground != null && menuForeground.gameObject.activeSelf)
                menuForeground.gameObject.SetActive(false);
        }

        internal void Stop()
        {
            if (gameObject.activeSelf)
                gameObject.SetActive(false);
        }
    }
}

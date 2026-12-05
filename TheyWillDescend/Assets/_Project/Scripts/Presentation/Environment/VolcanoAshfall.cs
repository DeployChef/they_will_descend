using UnityEngine;

namespace TheyWillDescend.Presentation.Environment
{
    [DisallowMultipleComponent, RequireComponent(typeof(ParticleSystem))]
    public sealed class VolcanoAshfall : MonoBehaviour
    {
        [SerializeField] private Light ventLight;

        [Header("Ashfall Smoke")]
        [SerializeField, Min(0f)] private float emissionMultiplier = 1.2f;
        [SerializeField, Min(0f)] private float startSizeMultiplier = 1.22f;
        [SerializeField] private Color smokeTint = new(0.61f, 0.54f, 0.48f, 1f);
        [SerializeField, Min(0f), Tooltip("Horizontal acceleration at normal wind strength, in world units/s².")]
        private float windAcceleration = 0.20f;

        [Header("Ashfall Vent Light")]
        [SerializeField, Min(0f)] private float lightIntensityMultiplier = 1.35f;
        [SerializeField, Min(0f)] private float lightRangeMultiplier = 1.05f;
        [SerializeField] private Color lightColor = new(0.96f, 0.32f, 0.045f, 1f);

        private ParticleSystem _smoke;
        private float _baseEmission;
        private float _baseSize;
        private Color _baseLightColor;
        private float _baseLightIntensity;
        private float _baseLightRange;
        private bool _baseColorBySpeedEnabled;
        private ParticleSystem.MinMaxGradient _baseColorBySpeed;
        private bool _baseForceEnabled;
        private ParticleSystemSimulationSpace _baseForceSpace;
        private ParticleSystem.MinMaxCurve _baseForceX;
        private ParticleSystem.MinMaxCurve _baseForceY;
        private ParticleSystem.MinMaxCurve _baseForceZ;
        private float _ashIntensity;
        private Vector2 _weatherWind;
        private bool _applied;
        private bool _settingsChanged;

        private void OnValidate() => _settingsChanged = true;

        private void OnEnable() => Apply(_ashIntensity, _weatherWind);

        private void Update()
        {
            if (_settingsChanged && _applied)
                Apply(_ashIntensity, _weatherWind);
        }

        internal void Apply(float intensity, Vector2 weatherWind)
        {
            _ashIntensity = intensity;
            _weatherWind = weatherWind;
            _settingsChanged = false;
            if (!isActiveAndEnabled)
                return;
            if (intensity <= 0f)
            {
                Restore();
                return;
            }

            if (!_applied)
                CaptureBaseline();

            var emission = _smoke.emission;
            emission.rateOverTimeMultiplier = _baseEmission * Mathf.Lerp(1f, emissionMultiplier, intensity);
            var main = _smoke.main;
            main.startSizeMultiplier = _baseSize * Mathf.Lerp(1f, startSizeMultiplier, intensity);

            // This module tints the particles already in flight and preserves their color-over-lifetime fade.
            var tint = _smoke.colorBySpeed;
            tint.color = Color.Lerp(Color.white, smokeTint, intensity);
            tint.enabled = true;

            var force = _smoke.forceOverLifetime;
            Vector2 acceleration = weatherWind * (windAcceleration * intensity);
            force.space = ParticleSystemSimulationSpace.World;
            force.x = acceleration.x;
            force.y = 0f;
            force.z = acceleration.y;
            force.enabled = acceleration.sqrMagnitude > 0f;

            if (ventLight != null)
            {
                ventLight.color = Color.Lerp(_baseLightColor, lightColor, intensity);
                ventLight.intensity = _baseLightIntensity * Mathf.Lerp(1f, lightIntensityMultiplier, intensity);
                ventLight.range = _baseLightRange * Mathf.Lerp(1f, lightRangeMultiplier, intensity);
            }
        }

        private void CaptureBaseline()
        {
            _smoke = GetComponent<ParticleSystem>();
            _baseEmission = _smoke.emission.rateOverTimeMultiplier;
            _baseSize = _smoke.main.startSizeMultiplier;
            var tint = _smoke.colorBySpeed;
            _baseColorBySpeedEnabled = tint.enabled;
            _baseColorBySpeed = tint.color;
            var force = _smoke.forceOverLifetime;
            _baseForceEnabled = force.enabled;
            _baseForceSpace = force.space;
            _baseForceX = force.x;
            _baseForceY = force.y;
            _baseForceZ = force.z;
            if (ventLight != null)
            {
                _baseLightColor = ventLight.color;
                _baseLightIntensity = ventLight.intensity;
                _baseLightRange = ventLight.range;
            }
            _applied = true;
        }

        private void OnDisable() => Restore();

        private void Restore()
        {
            if (!_applied)
                return;

            _applied = false;
            var emission = _smoke.emission;
            emission.rateOverTimeMultiplier = _baseEmission;
            var main = _smoke.main;
            main.startSizeMultiplier = _baseSize;
            var tint = _smoke.colorBySpeed;
            tint.color = _baseColorBySpeed;
            tint.enabled = _baseColorBySpeedEnabled;
            var force = _smoke.forceOverLifetime;
            force.space = _baseForceSpace;
            force.x = _baseForceX;
            force.y = _baseForceY;
            force.z = _baseForceZ;
            force.enabled = _baseForceEnabled;
            if (ventLight != null)
            {
                ventLight.color = _baseLightColor;
                ventLight.intensity = _baseLightIntensity;
                ventLight.range = _baseLightRange;
            }
        }
    }
}

using UnityEngine;
using UnityEngine.VFX;

namespace TheyWillDescend.Presentation.Environment
{
    [DisallowMultipleComponent, RequireComponent(typeof(VisualEffect))]
    public sealed class WeatherAshfall : MonoBehaviour
    {
        private static readonly int SpawnRateId = Shader.PropertyToID("AshSpawnRate");
        private static readonly int SizeMinId = Shader.PropertyToID("AshSizeMin");
        private static readonly int SizeMaxId = Shader.PropertyToID("AshSizeMax");
        private static readonly int VelocityMinId = Shader.PropertyToID("AshVelocityMin_vector");
        private static readonly int VelocityMaxId = Shader.PropertyToID("AshVelocityMax_vector");
        private static readonly int AirVelocityId = Shader.PropertyToID("AshAirVelocity_vector");

        [SerializeField, Min(0f)] private float flakesPerSecond = 600f;
        [SerializeField, Tooltip("Minimum and maximum particle size in world units.")]
        private Vector2 flakeSize = new(0.085f, 0.18f);
        [SerializeField, Tooltip("Minimum and maximum initial downward speed in world units per second.")]
        private Vector2 settlingSpeed = new(0.55f, 2.1f);
        [SerializeField, Min(0f)] private float driftSpeed = 2.4f;

        private VisualEffect _effect;
        private float _intensity;
        private Vector2 _weatherWind;
        private bool _settingsChanged;

        private void OnValidate() => _settingsChanged = true;

        private void Update()
        {
            if (_settingsChanged && _effect != null)
                Apply(_intensity, _weatherWind);
        }

        internal void Apply(float intensity, Vector2 weatherWind)
        {
            _intensity = intensity;
            _weatherWind = weatherWind;
            _settingsChanged = false;

            float spawnRate = flakesPerSecond * intensity;
            if (spawnRate <= 0f && !gameObject.activeSelf)
                return;

            if (_effect == null)
                _effect = GetComponent<VisualEffect>();

            Vector2 drift = weatherWind * driftSpeed;
            float slowest = Mathf.Max(0f, settlingSpeed.x);
            float fastest = Mathf.Max(slowest, settlingSpeed.y);
            float smallest = Mathf.Max(0f, flakeSize.x);

            _effect.SetFloat(SpawnRateId, spawnRate);
            _effect.SetFloat(SizeMinId, smallest);
            _effect.SetFloat(SizeMaxId, Mathf.Max(smallest, flakeSize.y));
            _effect.SetVector3(VelocityMinId, new Vector3(drift.x * 0.35f - 0.4f, -fastest, drift.y * 0.35f - 0.4f));
            _effect.SetVector3(VelocityMaxId, new Vector3(drift.x * 0.35f + 0.4f, -slowest, drift.y * 0.35f + 0.4f));
            _effect.SetVector3(AirVelocityId, new Vector3(drift.x, -(slowest + fastest) * 0.5f, drift.y));

            if (spawnRate > 0f && !gameObject.activeSelf)
                gameObject.SetActive(true);
        }

        internal void StopWhenFinished()
        {
            if (gameObject.activeSelf && (_effect == null || _effect.culled || _effect.aliveParticleCount == 0))
                Stop();
        }

        internal void Stop()
        {
            if (gameObject.activeSelf)
                gameObject.SetActive(false);
        }
    }
}

using System;
using UnityEngine;

namespace TheyWillDescend.Presentation.Environment
{
    [Serializable]
    internal sealed class WeatherLightningFlash
    {
        [SerializeField, Min(0f)] private float skyExposureBoost = 1.35f;
        [SerializeField, Min(0f)] private float lightIntensity = 1.7f;
        [SerializeField] private Color lightColor = new(0.72f, 0.82f, 1f);
        [SerializeField] private Vector3 lightRotation = new(27f, 205f, 0f);
        [SerializeField, Min(0.08f)] private float flashDuration = 0.24f;
        [SerializeField] private Vector2 intervalSeconds = new(7f, 15f);
        [SerializeField, Range(0f, 1f)] private float repeatFlashChance = 0.55f;

        private readonly Pulse[] _pulses = new Pulse[3];
        private System.Random _random;
        private Light _light;
        private bool _automatic;
        private int _pulseCount;
        private float _burstStart;
        private float _nextBurst;

        private readonly struct Pulse
        {
            private readonly float _start;
            private readonly float _duration;
            private readonly float _peak;

            public Pulse(float start, float duration, float peak)
            {
                _start = start;
                _duration = duration;
                _peak = peak;
            }

            public float End => _start + _duration;

            public float Evaluate(float burstAge)
            {
                float age = burstAge - _start;
                if (age <= 0f || age >= _duration)
                    return 0f;

                float attackEnd = Mathf.Min(0.018f, _duration * 0.2f);
                float decayStart = Mathf.Min(0.055f, _duration * 0.36f);
                float attack = Mathf.SmoothStep(0f, 1f, age / attackEnd);
                float decay = 1f - Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(decayStart, _duration, age));
                return _peak * attack * decay;
            }
        }

        public void Tick(bool automatic, float now, TimeLightController timeLight, Transform parent)
        {
            if (automatic != _automatic)
            {
                if (!automatic)
                    Stop(timeLight);
                else
                    _nextBurst = now + 0.65f;

                _automatic = automatic;
            }

            if (_automatic && _pulseCount == 0 && now >= _nextBurst)
                PlayBurst(now);

            if (_pulseCount == 0)
                return;

            float age = now - _burstStart;
            if (age >= _pulses[_pulseCount - 1].End)
            {
                EndBurst(timeLight);
                return;
            }

            float strength = 0f;
            for (int index = 0; index < _pulseCount; index++)
                strength += _pulses[index].Evaluate(age);

            if (timeLight != null && timeLight.isActiveAndEnabled)
                timeLight.SetLightningSkyExposure(strength * skyExposureBoost);

            float intensity = strength * lightIntensity;
            if (intensity > 0f)
            {
                if (_light == null)
                    _light = CreateLight(parent);

                _light.transform.rotation = Quaternion.Euler(lightRotation);
                _light.color = lightColor;
                _light.intensity = intensity;
                _light.enabled = true;
            }
            else if (_light != null && _light.enabled)
            {
                _light.intensity = 0f;
                _light.enabled = false;
            }
        }

        public void PlayBurst(float now, bool previewTriple = false)
        {
            _random ??= new System.Random();

            _pulseCount = 1;
            if (previewTriple)
                _pulseCount = 3;
            else if (_random.NextDouble() < repeatFlashChance)
                _pulseCount = _random.NextDouble() < 0.35 ? 3 : 2;

            _burstStart = now;
            float duration = Mathf.Max(0.08f, flashDuration);
            float firstDuration = _pulseCount == 1 ? duration : Mathf.Max(0.07f, duration * RandomBetween(0.34f, 0.48f));
            _pulses[0] = new Pulse(0f, firstDuration, 1f);
            for (int index = 1; index < _pulseCount; index++)
            {
                float start = _pulses[index - 1].End + RandomBetween(0.05f, 0.085f);
                float pulseDuration = Mathf.Max(0.065f, duration * RandomBetween(0.32f, 0.48f));
                _pulses[index] = new Pulse(start, pulseDuration, RandomBetween(0.5f, 0.85f));
            }

            if (_automatic)
            {
                float minInterval = Mathf.Max(_pulses[_pulseCount - 1].End + 0.1f, intervalSeconds.x);
                float maxInterval = Mathf.Max(minInterval, intervalSeconds.y);
                _nextBurst = now + RandomBetween(minInterval, maxInterval);
            }
        }

        public void Stop(TimeLightController timeLight)
        {
            _automatic = false;
            EndBurst(timeLight);
        }

        public void ReleaseLight()
        {
            if (_light != null)
                UnityEngine.Object.Destroy(_light.gameObject);
        }

        private float RandomBetween(float min, float max)
        {
            return Mathf.Lerp(min, max, (float)_random.NextDouble());
        }

        private void EndBurst(TimeLightController timeLight)
        {
            _pulseCount = 0;
            if (timeLight != null)
                timeLight.SetLightningSkyExposure(0f);
            if (_light != null)
            {
                _light.intensity = 0f;
                _light.enabled = false;
            }
        }

        private static Light CreateLight(Transform parent)
        {
            var source = new GameObject("Lightning Flash (Runtime)");
            source.transform.SetParent(parent, false);
            var light = source.AddComponent<Light>();
            light.type = LightType.Directional;
            light.shadows = LightShadows.None;
            light.bounceIntensity = 0f;
            light.intensity = 0f;
            light.enabled = false;
            return light;
        }
    }
}

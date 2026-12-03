using System;
using UnityEngine;

namespace TheyWillDescend.Presentation.Environment
{
    [Serializable]
    internal sealed class WeatherSurfaceWetness
    {
        private static readonly int WetnessId = Shader.PropertyToID("_TwdPlateauWetness");

        [SerializeField, Min(1f)] private float fullWetnessRainRate = 15000f;
        [SerializeField, Tooltip("X is the normalized rain rate. Y is the target surface wetness.")]
        private AnimationCurve wetnessByRain = new(new Keyframe(0f, 0f, 2.2f, 2.2f),
            new Keyframe(0.2f, 0.44f, 1.1f, 1.1f), new Keyframe(1f, 1f));
        [SerializeField, Min(0f)] private float wettingSeconds = 9f;
        [SerializeField, Min(0f)] private float dryingSeconds = 32f;

        private float _wetness;

        public void Tick(float rainRate, float deltaTime)
        {
            float normalizedRain = Mathf.Clamp01(rainRate / Mathf.Max(1f, fullWetnessRainRate));
            float target = 0f;
            if (normalizedRain > 0f)
                target = wetnessByRain != null ? Mathf.Clamp01(wetnessByRain.Evaluate(normalizedRain)) : normalizedRain;

            float duration = target > _wetness ? wettingSeconds : dryingSeconds;
            float next = duration > 0f ? Mathf.MoveTowards(_wetness, target, deltaTime / duration) : target;
            if (next == _wetness)
                return;

            _wetness = next;
            Shader.SetGlobalFloat(WetnessId, _wetness);
        }

        public void Reset()
        {
            _wetness = 0f;
            Shader.SetGlobalFloat(WetnessId, 0f);
        }
    }
}

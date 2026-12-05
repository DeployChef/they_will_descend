using System;
using UnityEngine;

namespace TheyWillDescend.Presentation.Environment
{
    [Serializable]
    internal sealed class WeatherSurfaceAshDeposit
    {
        private static readonly int DepositId = Shader.PropertyToID("_TwdPlateauAshDeposit");

        [SerializeField, Min(0.1f), Tooltip("Seconds to reach full coverage in continuous ashfall.")]
        private float accumulationSeconds = 25f;

        [SerializeField, Min(0.1f), Tooltip("Seconds for a full ash deposit to disappear in clear weather.")]
        private float clearWeatherFadeSeconds = 120f;

        [SerializeField, Min(0.1f), Tooltip("Seconds to remove a full deposit at the reference rain rate.")]
        private float washOffSeconds = 32f;

        [SerializeField, Min(1f)] private float fullWashOffRainRate = 15000f;

        private float _amount;

        public void Tick(float ashIntensity, float rainRate, float deltaTime)
        {
            float ash = Mathf.Clamp01(ashIntensity);
            float accumulationRate = ash / Mathf.Max(accumulationSeconds, 0.1f);
            float rainIntensity = Mathf.Clamp01(rainRate / Mathf.Max(fullWashOffRainRate, 1f));
            float washOffRate = rainIntensity / Mathf.Max(washOffSeconds, 0.1f);
            float clearWeatherFadeRate = ash == 0f && rainIntensity == 0f
                ? 1f / Mathf.Max(clearWeatherFadeSeconds, 0.1f)
                : 0f;
            float next = Mathf.Clamp01(_amount + (accumulationRate - washOffRate - clearWeatherFadeRate) * deltaTime);
            if (next == _amount)
                return;

            _amount = next;
            Shader.SetGlobalFloat(DepositId, _amount);
        }

        public void Reset()
        {
            _amount = 0f;
            Shader.SetGlobalFloat(DepositId, 0f);
        }
    }
}

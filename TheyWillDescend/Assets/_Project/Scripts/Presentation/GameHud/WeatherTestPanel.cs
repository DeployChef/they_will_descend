using TheyWillDescend.Presentation.Environment;
using UnityEngine;
using UnityEngine.UI;

namespace TheyWillDescend.Presentation.GameHud
{
    public sealed class WeatherTestPanel : MonoBehaviour
    {
        [SerializeField] private WeatherPresenter weather;
        [SerializeField] private Button clear;
        [SerializeField] private Button lightRain;
        [SerializeField] private Button heavyRain;
        [SerializeField] private Button normalWind;
        [SerializeField] private Button strongWind;
        [Header("Light Rain")]
        [SerializeField, Min(0f)] private float lightRainRate = 1500f;
        [SerializeField, Min(0.01f)] private float lightRainFallSpeedMultiplier = 0.8f;
        [SerializeField, Min(0f)] private float lightRainTiltMultiplier = 1f;
        [Header("Heavy Rain")]
        [SerializeField, Min(0f)] private float heavyRainRate = 5000f;
        [SerializeField, Min(0.01f)] private float heavyRainFallSpeedMultiplier = 1.2f;
        [SerializeField, Min(0f)] private float heavyRainTiltMultiplier = 1f;
        [Header("Wind")]
        [SerializeField, Min(1f)] private float strongWindMultiplier = 2f;
        [Header("Appearance")]
        [SerializeField] private Color normalColor = new(0.14f, 0.21f, 0.22f, 1f);
        [SerializeField] private Color selectedColor = new(0.31f, 0.45f, 0.38f, 1f);

        private void OnEnable()
        {
            HudButtons.Bind(clear, SetClear);
            HudButtons.Bind(lightRain, SetLightRain);
            HudButtons.Bind(heavyRain, SetHeavyRain);
            HudButtons.Bind(normalWind, SetNormalWind);
            HudButtons.Bind(strongWind, SetStrongWind);
            RefreshSelection();
        }

        private void OnDisable()
        {
            HudButtons.Unbind(clear, SetClear);
            HudButtons.Unbind(lightRain, SetLightRain);
            HudButtons.Unbind(heavyRain, SetHeavyRain);
            HudButtons.Unbind(normalWind, SetNormalWind);
            HudButtons.Unbind(strongWind, SetStrongWind);
        }

        private void SetClear() => SetRain(0f, 1f, 1f);
        private void SetLightRain() => SetRain(lightRainRate, lightRainFallSpeedMultiplier, lightRainTiltMultiplier, 0f);
        private void SetHeavyRain() => SetRain(heavyRainRate, heavyRainFallSpeedMultiplier, heavyRainTiltMultiplier, 1f);
        private void SetNormalWind() => SetWind(1f, false);
        private void SetStrongWind() => SetWind(strongWindMultiplier, true);

        private void SetRain(float rate, float fallSpeedMultiplier, float tiltMultiplier, float? heavyRainBlend = null)
        {
            weather.SetWeather(rate, weather.TargetWindMultiplier,
                rainFallSpeedMultiplier: fallSpeedMultiplier, rainTiltMultiplier: tiltMultiplier,
                heavyRainBlend: heavyRainBlend);
            RefreshSelection();
        }

        private void SetWind(float multiplier, bool strongProfile)
        {
            weather.SetWindMultiplier(multiplier, strongProfile);
            RefreshSelection();
        }

        private void RefreshSelection()
        {
            float rainRate = weather != null ? weather.TargetRainRate : -1f;
            bool strongProfile = weather != null && weather.UsesStrongWindProfile;
            ShowSelection(clear, Mathf.Approximately(rainRate, 0f));
            ShowSelection(lightRain, Mathf.Approximately(rainRate, lightRainRate));
            ShowSelection(heavyRain, Mathf.Approximately(rainRate, heavyRainRate));
            ShowSelection(normalWind, weather != null && !strongProfile);
            ShowSelection(strongWind, strongProfile);
        }

        private void ShowSelection(Button button, bool selected)
        {
            if (button == null)
                return;

            button.interactable = weather != null;
            if (button.image != null)
                button.image.color = selected ? selectedColor : normalColor;
        }
    }
}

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
        [SerializeField] private Button ashfall;
        [SerializeField] private Button normalWind;
        [SerializeField] private Button strongWind;
        [SerializeField] private Button lightningOff;
        [SerializeField] private Button lightningOn;
        [SerializeField] private Button normalFog;
        [SerializeField] private Button denseFog;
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
        [Header("Fog")]
        [SerializeField] private WeatherFogPreset denseFogPreset;
        [SerializeField, Min(0f)] private float fogTransitionSeconds = 1.5f;
        [Header("Appearance")]
        [SerializeField] private Color normalColor = new(0.14f, 0.21f, 0.22f, 1f);
        [SerializeField] private Color selectedColor = new(0.31f, 0.45f, 0.38f, 1f);

        private void OnEnable()
        {
            HudButtons.Bind(clear, SetClear);
            HudButtons.Bind(lightRain, SetLightRain);
            HudButtons.Bind(heavyRain, SetHeavyRain);
            HudButtons.Bind(ashfall, SetAshfall);
            HudButtons.Bind(normalWind, SetNormalWind);
            HudButtons.Bind(strongWind, SetStrongWind);
            HudButtons.Bind(lightningOff, DisableLightning);
            HudButtons.Bind(lightningOn, EnableLightning);
            HudButtons.Bind(normalFog, SetNormalFog);
            HudButtons.Bind(denseFog, SetDenseFog);
            RefreshSelection();
        }

        private void OnDisable()
        {
            HudButtons.Unbind(clear, SetClear);
            HudButtons.Unbind(lightRain, SetLightRain);
            HudButtons.Unbind(heavyRain, SetHeavyRain);
            HudButtons.Unbind(ashfall, SetAshfall);
            HudButtons.Unbind(normalWind, SetNormalWind);
            HudButtons.Unbind(strongWind, SetStrongWind);
            HudButtons.Unbind(lightningOff, DisableLightning);
            HudButtons.Unbind(lightningOn, EnableLightning);
            HudButtons.Unbind(normalFog, SetNormalFog);
            HudButtons.Unbind(denseFog, SetDenseFog);
        }

        private void SetClear() => SetRain(0f, 1f, 1f, 0f);
        private void SetLightRain() => SetRain(lightRainRate, lightRainFallSpeedMultiplier, lightRainTiltMultiplier, 0f);
        private void SetHeavyRain() => SetRain(heavyRainRate, heavyRainFallSpeedMultiplier, heavyRainTiltMultiplier, 1f);
        private void SetNormalWind() => SetWind(1f, false);
        private void SetStrongWind() => SetWind(strongWindMultiplier, true);
        private void DisableLightning() => SetLightning(false);
        private void EnableLightning() => SetLightning(true);
        private void SetNormalFog() => SetFog(null);
        private void SetDenseFog() => SetFog(denseFogPreset);

        private void SetAshfall()
        {
            if (weather == null)
                return;

            weather.SetAshfall();
            RefreshSelection();
        }

        private void SetLightning(bool enabled)
        {
            if (weather == null)
                return;

            weather.SetLightningEnabled(enabled);
            RefreshSelection();
        }

        private void SetFog(WeatherFogPreset preset)
        {
            if (weather == null)
                return;

            weather.SetFogPreset(preset, fogTransitionSeconds);
            RefreshSelection();
        }

        private void SetRain(float rate, float fallSpeedMultiplier, float tiltMultiplier, float heavyRainBlend)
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
            bool ashfallSelected = weather != null && weather.AshfallSelected;
            ShowSelection(clear, Mathf.Approximately(rainRate, 0f) && !ashfallSelected);
            ShowSelection(lightRain, Mathf.Approximately(rainRate, lightRainRate));
            ShowSelection(heavyRain, Mathf.Approximately(rainRate, heavyRainRate));
            ShowSelection(ashfall, ashfallSelected, weather != null && weather.HasAshfall);
            ShowSelection(normalWind, weather != null && !strongProfile);
            ShowSelection(strongWind, strongProfile);
            ShowSelection(lightningOff, weather != null && !weather.LightningEnabled);
            ShowSelection(lightningOn, weather != null && weather.LightningEnabled);
            ShowSelection(normalFog, weather != null && weather.TargetFogPreset == weather.NormalFogPreset);
            ShowSelection(denseFog, weather != null && denseFogPreset != null && weather.TargetFogPreset == denseFogPreset,
                denseFogPreset != null);
        }

        private void ShowSelection(Button button, bool selected, bool available = true)
        {
            if (button == null)
                return;

            button.interactable = weather != null && available;
            if (button.image != null)
                button.image.color = selected ? selectedColor : normalColor;
        }
    }
}

using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.VFX;

namespace TheyWillDescend.Presentation.Environment
{
    [DisallowMultipleComponent]
    public sealed class WeatherPresenter : MonoBehaviour
    {
        private static readonly int RainRateId = Shader.PropertyToID("RainRate");
        private static readonly int RainWindId = Shader.PropertyToID("RainWind");
        private static readonly int RaindropSpeedId = Shader.PropertyToID("RaindropSpeed");
        private static readonly int WindStrengthOffsetId = Shader.PropertyToID("_TwdWeatherWindStrengthOffset");
        private static readonly WeatherState ClearWeather = new(0f, 1f, 1f, 1f, 0f, 0f, 0f);

        [SerializeField] private VisualEffect rain;
        [SerializeField] private WeatherAshfall ashfall;
        [SerializeField] private VolcanoAshfall volcanoAshfall;
        [SerializeField] private PointGrassWindController pointGrassWind;
        [SerializeField] private WeatherVegetationWind vegetationWind = new();
        [SerializeField] private TimeLightController timeLight;

        [Header("Fog")]
        [SerializeField] private MenuFogHeightController volumetricFog;
        [SerializeField] private WeatherFogPreset normalFogPreset;
        [SerializeField] private WeatherFogPreset ashfallFogPreset;

        [Header("Ashfall transition")]
        [SerializeField, Min(0f)] private float ashfallTransitionSeconds = 4f;

        [Header("Post-processing")]
        [SerializeField] private Volume ashfallPostProcessingVolume;

        [Header("Lightning")]
        [SerializeField] private bool lightningEnabled;
        [SerializeField] private WeatherLightningFlash lightning = new();

        [Header("Plateau Surface")]
        [SerializeField] private WeatherSurfaceWetness plateauWetness = new();
        [SerializeField] private WeatherSurfaceAshDeposit plateauAshDeposit = new();

        private WeatherState _current;
        private WeatherState _transitionStart;
        private WeatherState _target = ClearWeather;
        private VisualEffect _menuRain;
        private GameplayRainCameraFade _gameplayRainFade;
        private float _authoredRainWindStrength;
        private float _authoredMenuRainWindStrength;
        private float _authoredRainFallSpeed;
        private float _authoredMenuRainFallSpeed;
        private float _windDirectionDegrees;
        private Vector2 _windDirection;
        private float _duration;
        private float _elapsed;
        private bool _hasRainRate;
        private bool _initialized;
        private WeatherFogPreset _fogPreset;
        private WeatherFogSettings _fogTransitionStart;
        private float _fogDuration;
        private float _fogElapsed;

        public float TargetRainRate => _target.RainRate;
        public bool AshfallSelected => _target.AshIntensity > 0f;
        public bool HasAshfall => ashfall != null;
        public float TargetWindMultiplier => _target.Wind;
        public bool UsesStrongWindProfile => _target.WindProfile > 0.5f;
        public bool LightningEnabled => lightningEnabled;
        public WeatherFogPreset NormalFogPreset => normalFogPreset;
        public WeatherFogPreset TargetFogPreset => _fogPreset != null ? _fogPreset : normalFogPreset;

        private readonly struct WeatherState
        {
            public readonly float RainRate;
            public readonly float Wind;
            public readonly float FallSpeed;
            public readonly float Tilt;
            public readonly float WindProfile;
            public readonly float HeavyRainBlend;
            public readonly float AshIntensity;

            public WeatherState(float rainRate, float wind, float fallSpeed, float tilt, float windProfile,
                float heavyRainBlend, float ashIntensity)
            {
                RainRate = rainRate;
                Wind = wind;
                FallSpeed = fallSpeed;
                Tilt = tilt;
                WindProfile = windProfile;
                HeavyRainBlend = heavyRainBlend;
                AshIntensity = ashIntensity;
            }
        }

        private void Awake()
        {
            if (timeLight == null)
            {
                foreach (var root in gameObject.scene.GetRootGameObjects())
                {
                    timeLight = root.GetComponentInChildren<TimeLightController>(true);
                    if (timeLight != null)
                        break;
                }
            }

            _hasRainRate = rain != null && rain.HasFloat(RainRateId);
            if (rain != null)
            {
                _gameplayRainFade = rain.GetComponent<GameplayRainCameraFade>();
                var menuVolume = rain.GetComponentInChildren<MenuRainVolume>(true);
                if (menuVolume != null)
                    _menuRain = menuVolume.GetComponent<VisualEffect>();
            }
            _authoredRainWindStrength = ReadRainWindStrength(rain);
            _authoredMenuRainWindStrength = ReadRainWindStrength(_menuRain);
            _authoredRainFallSpeed = ReadRainFallSpeed(rain);
            _authoredMenuRainFallSpeed = ReadRainFallSpeed(_menuRain);
            _initialized = true;
        }

        private void OnEnable()
        {
            // Editor reloads can call lifecycle callbacks before Awake has cached the authored VFX values.
            if (!_initialized)
                return;

            plateauWetness.Reset();
            plateauAshDeposit.Reset();
            _fogElapsed = _fogDuration;
            _elapsed = _duration;
            Apply(_target);
            ApplyFog();
            if (_target.RainRate == 0f)
                DeactivateRain();
        }

        public void SetWeather(float rainRate, float windMultiplier, float? transitionSeconds = null,
            float rainFallSpeedMultiplier = 1f, float rainTiltMultiplier = 1f, float? windProfile = null,
            float? heavyRainBlend = null)
        {
            rainRate = Mathf.Max(0f, rainRate);
            bool clearingAsh = _target.AshIntensity > 0f || _current.AshIntensity > 0f;
            SetTarget(new WeatherState(rainRate, Mathf.Max(0f, windMultiplier),
                Mathf.Max(0.01f, rainFallSpeedMultiplier), Mathf.Max(0f, rainTiltMultiplier),
                Mathf.Clamp01(windProfile ?? _target.WindProfile),
                rainRate > 0f ? Mathf.Clamp01(heavyRainBlend ?? _target.HeavyRainBlend) : 0f, 0f),
                transitionSeconds ?? (clearingAsh ? ashfallTransitionSeconds : 0.8f));
        }

        public void SetAshfall(float? transitionSeconds = null)
        {
            if (ashfall != null)
                SetTarget(new WeatherState(0f, _target.Wind, 1f, 1f, _target.WindProfile, 0f, 1f),
                    transitionSeconds ?? ashfallTransitionSeconds);
        }

        private void SetTarget(WeatherState next, float transitionSeconds)
        {
            if (next.RainRate == _target.RainRate && next.Wind == _target.Wind
                && next.FallSpeed == _target.FallSpeed && next.Tilt == _target.Tilt
                && next.WindProfile == _target.WindProfile && next.HeavyRainBlend == _target.HeavyRainBlend
                && next.AshIntensity == _target.AshIntensity)
                return;

            _transitionStart = _current;
            _target = next;
            _duration = Mathf.Max(0f, transitionSeconds);
            _elapsed = 0f;
            if (isActiveAndEnabled && _duration == 0f)
            {
                Apply(_target);
                ApplyFog();
            }
        }

        public void SetWindMultiplier(float windMultiplier, bool strongProfile = false)
        {
            float ashTransitionRemaining = _current.AshIntensity != _target.AshIntensity ? _duration - _elapsed : 0f;
            SetTarget(new WeatherState(_target.RainRate, Mathf.Max(0f, windMultiplier), _target.FallSpeed,
                _target.Tilt, strongProfile ? 1f : 0f, _target.HeavyRainBlend, _target.AshIntensity),
                Mathf.Max(0.8f, ashTransitionRemaining));
        }

        public void SetLightningEnabled(bool enabled)
        {
            lightningEnabled = enabled;
            if (!enabled)
                lightning.Stop(timeLight);
        }

        public void SetFogPreset(WeatherFogPreset preset, float transitionSeconds = 1.5f)
        {
            if ((preset != null ? preset : normalFogPreset) == TargetFogPreset)
                return;

            _fogTransitionStart = EvaluateFog();
            _fogPreset = preset;
            _fogDuration = Mathf.Max(0f, transitionSeconds);
            _fogElapsed = 0f;
            if (isActiveAndEnabled)
                ApplyFog();
        }

        [ContextMenu("Preview Triple Lightning Flash (Play Mode)")]
        private void PreviewTripleLightningFlash()
        {
            if (Application.IsPlaying(gameObject) && isActiveAndEnabled)
                lightning.PlayBurst(Time.unscaledTime, previewTriple: true);
        }

        private void Update()
        {
            lightning.Tick(lightningEnabled, Time.unscaledTime, timeLight, transform);

            if (_elapsed < _duration)
            {
                _elapsed = Mathf.Min(_elapsed + Time.unscaledDeltaTime, _duration);
                float weight = Mathf.SmoothStep(0f, 1f, _elapsed / _duration);
                Apply(new WeatherState(
                    Mathf.Lerp(_transitionStart.RainRate, _target.RainRate, weight),
                    Mathf.Lerp(_transitionStart.Wind, _target.Wind, weight),
                    Mathf.Lerp(_transitionStart.FallSpeed, _target.FallSpeed, weight),
                    Mathf.Lerp(_transitionStart.Tilt, _target.Tilt, weight),
                    Mathf.Lerp(_transitionStart.WindProfile, _target.WindProfile, weight),
                    Mathf.Lerp(_transitionStart.HeavyRainBlend, _target.HeavyRainBlend, weight),
                    Mathf.Lerp(_transitionStart.AshIntensity, _target.AshIntensity, weight)));
            }

            _fogElapsed = Mathf.Min(_fogElapsed + Time.unscaledDeltaTime, _fogDuration);
            ApplyFog();
            plateauWetness.Tick(_current.RainRate, Time.unscaledDeltaTime);
            plateauAshDeposit.Tick(_current.AshIntensity, _current.RainRate, Time.unscaledDeltaTime);

            if (_target.RainRate == 0f && _current.RainRate == 0f && _hasRainRate && rain != null && rain.gameObject.activeSelf
                && !HasVisibleParticles(rain) && !HasVisibleParticles(_menuRain))
                DeactivateRain();

            if (ashfall != null && _target.AshIntensity == 0f && _current.AshIntensity == 0f)
                ashfall.StopWhenFinished();

            float directionDegrees = vegetationWind.GetWindDirectionDegrees(_current.WindProfile);
            if (!Mathf.Approximately(_windDirectionDegrees, directionDegrees))
                ApplyPrecipitationMotion(_current, directionDegrees);

            vegetationWind.Apply(_current.WindProfile, _current.Wind, _windDirectionDegrees, _windDirection,
                pointGrassWind, Time.deltaTime);
        }

        private WeatherFogSettings EvaluateFog()
        {
            var preset = TargetFogPreset;
            var target = preset != null ? preset.Settings : new WeatherFogSettings(
                timeLight != null ? timeLight.SceneFog : default,
                volumetricFog != null ? volumetricFog.SceneFog : default);
            if (ashfallFogPreset != null && _current.AshIntensity > 0f)
                target = preset == normalFogPreset
                    ? WeatherFogSettings.Lerp(target, ashfallFogPreset.Settings.WithWorldFogTint(1f), _current.AshIntensity)
                    : target.WithWorldFogTint(_current.AshIntensity);

            if (_fogElapsed >= _fogDuration)
                return target;

            float weight = Mathf.SmoothStep(0f, 1f, _fogElapsed / _fogDuration);
            return WeatherFogSettings.Lerp(_fogTransitionStart, target, weight);
        }

        private void ApplyFog()
        {
            bool usePreset = TargetFogPreset != null || _fogElapsed < _fogDuration
                || (ashfallFogPreset != null && _current.AshIntensity > 0f);
            var settings = usePreset ? EvaluateFog() : default;
            if (timeLight != null)
                timeLight.SetWeatherFog(usePreset ? settings.World : null);
            if (volumetricFog != null)
                volumetricFog.SetWeatherFog(usePreset ? settings.Volumetric : null, settings.VolumetricTint, timeLight);
        }

        private void Apply(WeatherState weather)
        {
            _current = weather;
            if (_hasRainRate && rain != null)
                rain.SetFloat(RainRateId, weather.RainRate);
            if (_gameplayRainFade != null)
                _gameplayRainFade.SetHeavyRainBlend(weather.HeavyRainBlend);
            if (timeLight != null)
                timeLight.SetWeatherLighting(weather.HeavyRainBlend, weather.AshIntensity);
            if (ashfallPostProcessingVolume != null)
                ashfallPostProcessingVolume.weight = weather.AshIntensity;

            ApplyPrecipitationMotion(weather, vegetationWind.GetWindDirectionDegrees(weather.WindProfile));
            if (_hasRainRate && rain != null && weather.RainRate > 0f && !rain.gameObject.activeSelf)
                rain.gameObject.SetActive(true);

            Shader.SetGlobalFloat(WindStrengthOffsetId, weather.Wind - 1f);
        }

        private void ApplyPrecipitationMotion(WeatherState weather, float directionDegrees)
        {
            _windDirectionDegrees = directionDegrees;
            float radians = directionDegrees * Mathf.Deg2Rad;
            _windDirection = new Vector2(Mathf.Cos(radians), Mathf.Sin(radians));

            // Both graphs use world X/Z. Their authored vectors provide each layer's reference strength.
            Vector2 sideways = _windDirection * (weather.Wind * weather.FallSpeed * weather.Tilt);
            ApplyRainMotion(rain, _authoredRainFallSpeed * weather.FallSpeed, sideways * _authoredRainWindStrength);
            ApplyRainMotion(_menuRain, _authoredMenuRainFallSpeed * weather.FallSpeed,
                sideways * _authoredMenuRainWindStrength);
            Vector2 weatherWind = _windDirection * weather.Wind;
            if (ashfall != null)
                ashfall.Apply(weather.AshIntensity, weatherWind);
            if (volcanoAshfall != null)
                volcanoAshfall.Apply(weather.AshIntensity, weatherWind);
        }

        private static float ReadRainWindStrength(VisualEffect effect)
        {
            return effect != null && effect.HasVector2(RainWindId) ? effect.GetVector2(RainWindId).magnitude : 0f;
        }

        private static float ReadRainFallSpeed(VisualEffect effect)
        {
            return effect != null && effect.HasFloat(RaindropSpeedId) ? effect.GetFloat(RaindropSpeedId) : 0f;
        }

        private static void ApplyRainMotion(VisualEffect effect, float fallSpeed, Vector2 wind)
        {
            if (effect == null)
                return;

            if (effect.HasFloat(RaindropSpeedId))
                effect.SetFloat(RaindropSpeedId, fallSpeed);
            if (effect.HasVector2(RainWindId))
                effect.SetVector2(RainWindId, wind);
        }

        private static bool HasVisibleParticles(VisualEffect effect)
        {
            return effect != null && effect.isActiveAndEnabled && !effect.culled && effect.aliveParticleCount > 0;
        }

        private void DeactivateRain()
        {
            if (_hasRainRate && rain != null)
                rain.gameObject.SetActive(false);
        }

        private void OnDisable()
        {
            if (!_initialized)
                return;

            lightning.Stop(timeLight);
            plateauWetness.Reset();
            plateauAshDeposit.Reset();
            if (timeLight != null)
                timeLight.SetWeatherFog(null);
            if (volumetricFog != null)
                volumetricFog.SetWeatherFog(null);
            Apply(ClearWeather);
            vegetationWind.Reset();
            if (pointGrassWind != null)
                pointGrassWind.SetWeatherWindMultiplier(1f);
            DeactivateRain();
            if (ashfall != null)
                ashfall.Stop();
        }

        private void OnDestroy()
        {
            lightning.ReleaseLight();
        }
    }
}

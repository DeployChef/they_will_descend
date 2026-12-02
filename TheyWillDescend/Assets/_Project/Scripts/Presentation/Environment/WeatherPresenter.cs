using UnityEngine;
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
        private static readonly WeatherState ClearWeather = new(0f, 1f, 1f, 1f, 0f, 0f);

        [SerializeField] private VisualEffect rain;
        [SerializeField] private PointGrassWindController pointGrassWind;
        [SerializeField] private WeatherVegetationWind vegetationWind = new();

        private WeatherState _current;
        private WeatherState _transitionStart;
        private WeatherState _target = ClearWeather;
        private VisualEffect _menuRain;
        private GameplayRainCameraFade _gameplayRainFade;
        private Vector2 _authoredRainWind;
        private Vector2 _authoredMenuRainWind;
        private float _authoredRainFallSpeed;
        private float _authoredMenuRainFallSpeed;
        private float _duration;
        private float _elapsed;
        private bool _hasRainRate;

        public float TargetRainRate => _target.RainRate;
        public float TargetWindMultiplier => _target.Wind;
        public bool UsesStrongWindProfile => _target.WindProfile > 0.5f;

        private readonly struct WeatherState
        {
            public readonly float RainRate;
            public readonly float Wind;
            public readonly float FallSpeed;
            public readonly float Tilt;
            public readonly float WindProfile;
            public readonly float HeavyRainBlend;

            public WeatherState(float rainRate, float wind, float fallSpeed, float tilt, float windProfile,
                float heavyRainBlend)
            {
                RainRate = rainRate;
                Wind = wind;
                FallSpeed = fallSpeed;
                Tilt = tilt;
                WindProfile = windProfile;
                HeavyRainBlend = heavyRainBlend;
            }
        }

        private void Awake()
        {
            _hasRainRate = rain != null && rain.HasFloat(RainRateId);
            if (rain != null)
            {
                _gameplayRainFade = rain.GetComponent<GameplayRainCameraFade>();
                var menuVolume = rain.GetComponentInChildren<MenuRainVolume>(true);
                if (menuVolume != null)
                    _menuRain = menuVolume.GetComponent<VisualEffect>();
            }
            _authoredRainWind = ReadRainWind(rain);
            _authoredMenuRainWind = ReadRainWind(_menuRain);
            _authoredRainFallSpeed = ReadRainFallSpeed(rain);
            _authoredMenuRainFallSpeed = ReadRainFallSpeed(_menuRain);
        }

        private void OnEnable()
        {
            _elapsed = _duration;
            Apply(_target);
            if (_target.RainRate == 0f)
                DeactivateRain();
        }

        public void SetWeather(float rainRate, float windMultiplier, float transitionSeconds = 0.8f,
            float rainFallSpeedMultiplier = 1f, float rainTiltMultiplier = 1f, float? windProfile = null,
            float? heavyRainBlend = null)
        {
            var next = new WeatherState(Mathf.Max(0f, rainRate), Mathf.Max(0f, windMultiplier),
                Mathf.Max(0.01f, rainFallSpeedMultiplier), Mathf.Max(0f, rainTiltMultiplier),
                Mathf.Clamp01(windProfile ?? _target.WindProfile),
                Mathf.Clamp01(heavyRainBlend ?? _target.HeavyRainBlend));
            if (next.RainRate == _target.RainRate && next.Wind == _target.Wind
                && next.FallSpeed == _target.FallSpeed && next.Tilt == _target.Tilt
                && next.WindProfile == _target.WindProfile && next.HeavyRainBlend == _target.HeavyRainBlend)
                return;

            _transitionStart = _current;
            _target = next;
            _duration = Mathf.Max(0f, transitionSeconds);
            _elapsed = 0f;
            if (isActiveAndEnabled && _duration == 0f)
                Apply(_target);
        }

        public void SetWindMultiplier(float windMultiplier, bool strongProfile = false)
        {
            SetWeather(_target.RainRate, windMultiplier,
                rainFallSpeedMultiplier: _target.FallSpeed, rainTiltMultiplier: _target.Tilt,
                windProfile: strongProfile ? 1f : 0f);
        }

        private void Update()
        {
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
                    Mathf.Lerp(_transitionStart.HeavyRainBlend, _target.HeavyRainBlend, weight)));
            }

            if (_target.RainRate == 0f && _current.RainRate == 0f && _hasRainRate && rain != null && rain.gameObject.activeSelf
                && !HasVisibleParticles(rain) && !HasVisibleParticles(_menuRain))
                DeactivateRain();

            vegetationWind.Apply(_current.WindProfile, _current.Wind, pointGrassWind, Time.deltaTime);
        }

        private void Apply(WeatherState weather)
        {
            _current = weather;
            if (_hasRainRate && rain != null)
                rain.SetFloat(RainRateId, weather.RainRate);
            if (_gameplayRainFade != null)
                _gameplayRainFade.SetHeavyRainBlend(weather.HeavyRainBlend);

            // Scale both axes together when changing fall speed to preserve the authored tilt.
            float sideways = weather.Wind * weather.FallSpeed * weather.Tilt;
            ApplyRainMotion(rain, _authoredRainFallSpeed * weather.FallSpeed, _authoredRainWind * sideways);
            ApplyRainMotion(_menuRain, _authoredMenuRainFallSpeed * weather.FallSpeed, _authoredMenuRainWind * sideways);
            if (_hasRainRate && rain != null && weather.RainRate > 0f && !rain.gameObject.activeSelf)
                rain.gameObject.SetActive(true);

            Shader.SetGlobalFloat(WindStrengthOffsetId, weather.Wind - 1f);
        }

        private static Vector2 ReadRainWind(VisualEffect effect)
        {
            return effect != null && effect.HasVector2(RainWindId) ? effect.GetVector2(RainWindId) : Vector2.zero;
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
            Apply(ClearWeather);
            vegetationWind.Reset();
            if (pointGrassWind != null)
                pointGrassWind.SetWeatherWindMultiplier(1f);
            DeactivateRain();
        }
    }
}

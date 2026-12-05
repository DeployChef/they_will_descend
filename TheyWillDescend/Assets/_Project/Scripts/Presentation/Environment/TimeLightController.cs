using UnityEngine;
using Unity.Entities;
using TheyWillDescend.Simulation.Time;
using TheyWillDescend.Simulation.Session;
using TheyWillDescend.Presentation.Cameras;
using TheyWillDescend.Presentation.Rendering;

namespace TheyWillDescend.Presentation.Environment
{
    /// <summary>
    /// Связывает GameTime (ECS) с Directional Light и Skybox в Unity.
    /// Pull-паттерн: в LateUpdate читает ECS и применяет к Unity-объектам.
    /// Не пишет в ECS.
    /// </summary>
    public class TimeLightController : MonoBehaviour
    {
        [Header("Light Setup")]
        [SerializeField] private Light dayLight;

        [Header("Daylight Transition")]
        [Tooltip("Доля дневного света для неба, фонового освещения и тумана. X: доля суток, 0.5 = 12:00.")]
        [SerializeField] private AnimationCurve daylightBlendCurve = new(
            new Keyframe(4.5f / 24f, 0f),
            new Keyframe(7.75f / 24f, 1f),
            new Keyframe(16.75f / 24f, 1f),
            new Keyframe(18.5f / 24f, 0.62f, -5.5f, -5.5f),
            new Keyframe(21f / 24f, 0.16f, -3.8f, -3.8f),
            new Keyframe(22.5f / 24f, 0f));

        [Header("Day/Night Curve (Intensity)")]
        [SerializeField] private AnimationCurve lightIntensityCurve;
        [SerializeField, Min(0f)] private float dayLightIntensity = 1f;
        [SerializeField, Min(0f)] private float nightLightIntensity = 0f;

        [Header("Plateau Night Lighting")]
        [SerializeField] private Light plateauNightLight;
        [Tooltip("Интенсивность подсветки плато при полностью ночном небе.")]
        [SerializeField, Min(0f)] private float plateauNightLightIntensity;

        [Header("Ambient Lighting")]
        [SerializeField] private bool useAmbientLighting = true;
        [SerializeField] private Color dayAmbientColor = Color.white;
        [SerializeField] private Color nightAmbientColor = new Color(124f / 255f, 167f / 255f, 250f / 255f, 1f);

        [Header("Heavy Rain Lighting")]
        [SerializeField, Range(0f, 1f)] private float heavyRainDirectionalMultiplier = 0.42f;
        [SerializeField, Range(0f, 1f)] private float heavyRainNightLightMultiplier = 0.55f;
        [SerializeField, Min(0f)] private float heavyRainAmbientMultiplier = 1.12f;
        [SerializeField] private Color heavyRainDayAmbientTint = new(0.90f, 0.94f, 1f, 1f);
        [SerializeField, Range(0f, 1f)] private float heavyRainShadowMultiplier = 0.72f;

        [Header("Ashfall Lighting")]
        [SerializeField, Range(0f, 1f)] private float ashfallSunMultiplier = 0.14f;
        [SerializeField, Range(0f, 1f)] private float ashfallNightLightMultiplier = 0.95f;
        [SerializeField, Range(0f, 1f)] private float ashfallDayAmbientMultiplier = 0.80f;
        [SerializeField, Range(0f, 1f)] private float ashfallNightAmbientMultiplier = 0.94f;
        [SerializeField] private Color ashfallDayAmbientTint = new(0.92f, 0.89f, 0.83f, 1f);
        [SerializeField, Range(0f, 1f)] private float ashfallShadowMultiplier = 0.36f;

        [Header("Sun Angle")]
        [Tooltip("Высота солнца в градусах. X: доля суток, 0.5 = 12:00.")]
        [SerializeField] private AnimationCurve sunElevationCurve = new(
            new Keyframe(4f / 24f, -10f),
            new Keyframe(6f / 24f, 12f, 240f, 240f),
            new Keyframe(9f / 24f, 45f, 230f, 230f),
            new Keyframe(12f / 24f, 67f),
            new Keyframe(15f / 24f, 46f, -225f, -225f),
            new Keyframe(18f / 24f, 14f, -220f, -220f),
            new Keyframe(20.25f / 24f, -10f));
        [SerializeField, Range(0f, 360f)] private float noonSunAzimuth = 180f;

        [Header("Color Presets")]
        [SerializeField] private Color nightColor = new Color(0.1f, 0.1f, 0.2f, 1f);
        [SerializeField] private Color dawnColor = new Color(1f, 0.6f, 0.3f, 1f);
        [SerializeField] private Color dayColor = new Color(1f, 1f, 1f, 1f);
        [SerializeField] private Color duskColor = new Color(1f, 0.4f, 0.1f, 1f);

        [Header("Shadow Settings")]
        [SerializeField] private bool useShadows = true;
        [SerializeField] private float minShadowIntensity = 0f;
        [SerializeField] private float maxShadowIntensity = 1f;

        [Header("Reflection Probe")]
        [SerializeField] private bool useReflectionProbeIntensity = true;
        [SerializeField] private float dayProbeIntensity = 1f;
        [SerializeField] private float nightProbeIntensity = 0f;

        [Header("Fog")]
        [Tooltip("Контроллер применяет эти настройки тумана по игровому времени суток.")]
        [SerializeField] private bool useFog = true;
        [Tooltip("Linear: дистанции Start/End. Exponential и Exponential Squared: Density.")]
        [SerializeField] private FogMode fogMode = FogMode.Exponential;
        [ColorUsage(false)]
        [SerializeField] private Color nightFogColor = new Color(0.05f, 0.05f, 0.12f);
        [ColorUsage(false)]
        [SerializeField] private Color dayFogColor = new Color(0.6f, 0.75f, 1f);

        [Header("Fog - Linear Distances")]
        [Tooltip("Только Linear. Дистанция начала дымки от камеры днём, в единицах мира.")]
        [SerializeField, Min(0f)] private float dayFogStartDistance = 140f;
        [Tooltip("Только Linear. Дистанция полного перехода в цвет тумана днём.")]
        [SerializeField, Min(0.01f)] private float dayFogEndDistance = 650f;
        [Tooltip("Только Linear. Дистанция начала дымки от камеры ночью.")]
        [SerializeField, Min(0f)] private float nightFogStartDistance = 100f;
        [Tooltip("Только Linear. Дистанция полного перехода в цвет тумана ночью.")]
        [SerializeField, Min(0.01f)] private float nightFogEndDistance = 450f;

        [Header("Fog - Exponential Density")]
        [Tooltip("Только Exponential / Exponential Squared. В Linear не используется.")]
        [SerializeField, Min(0f)] private float nightFogDensity = 0.015f;
        [Tooltip("Только Exponential / Exponential Squared. В Linear не используется.")]
        [SerializeField, Min(0f)] private float dayFogDensity = 0.003f;

        [Header("Fog - World Mask")]
        [Tooltip("Дымка с маской в мировых XZ. Выключите для сравнения со встроенным туманом Unity.")]
        [SerializeField] private bool useMaskedFog;
        [Tooltip("WorldFogRenderFeature на активном URP Renderer. При отсутствии используется встроенный Fog.")]
        [SerializeField] private WorldFogRenderFeature maskedFogFeature;
        [Tooltip("Центр плато в мировых координатах X/Z.")]
        [SerializeField] private Vector2 fogMaskCenterXZ = Vector2.zero;

        [Header("Fog - Day World Mask")]
        [Tooltip("Радиус области с силой Plateau Fog Strength. Дальше начинается плавный переход.")]
        [SerializeField, Min(0f)] private float fogClearRadius = 100f;
        [Tooltip("Ширина перехода от плато к полной силе дымки внешнего леса.")]
        [SerializeField, Min(0.01f)] private float fogTransitionWidth = 100f;
        [Tooltip("Множитель дымки внутри радиуса плато в игровой камере. 1 сохраняет прежнюю силу.")]
        [SerializeField, Range(0f, 1f)] private float plateauFogStrength = 1f;
        [Tooltip("Множитель над плато в камере меню. Плавно смешивается по переходу камеры.")]
        [SerializeField, Range(0f, 1f)] private float menuPlateauFogStrength = 0.12f;
        [Tooltip("Множитель дымки за внешней границей перехода. 1 — обычная дистанционная дымка.")]
        [SerializeField, Range(0f, 2f)] private float forestFogStrength = 1f;
        [Tooltip("Максимальная непрозрачность дымки. 1 позволяет полностью скрывать дальние поверхности.")]
        [SerializeField, Range(0f, 1f)] private float maximumFogOpacity = 0.95f;

        [Header("Fog - Night World Mask")]
        [SerializeField, Min(0f)] private float nightFogClearRadius = 100f;
        [SerializeField, Min(0.01f)] private float nightFogTransitionWidth = 100f;
        [SerializeField, Range(0f, 1f)] private float nightPlateauFogStrength = 1f;
        [SerializeField, Range(0f, 1f)] private float nightMenuPlateauFogStrength = 0.12f;
        [SerializeField, Range(0f, 2f)] private float nightForestFogStrength = 1f;
        [SerializeField, Range(0f, 1f)] private float nightMaximumFogOpacity = 0.95f;

        [Header("Skybox")]
        [SerializeField] private bool useSkyboxExposure = true;
        [SerializeField] private AnimationCurve skyboxExposureCurve;
        [SerializeField] private Material daySkyboxMaterial;
        [SerializeField] private Material nightSkyboxMaterial;
        [Tooltip("Множитель яркости дневного скайбокса. 1 = как в исходном материале")]
        [SerializeField, Range(0f, 8f)] private float daySkyboxExposure = 1f;
        [Tooltip("Множитель яркости ночного скайбокса. 1 = как в исходном материале")]
        [SerializeField, Range(0f, 8f)] private float nightSkyboxExposure = 1f;

        [Header("Ashfall Skybox")]
        [SerializeField] private Material ashfallSkyboxMaterial;
        [SerializeField, Range(0f, 8f)] private float ashfallDaySkyboxExposure = 1f;
        [SerializeField, Range(0f, 8f)] private float ashfallNightSkyboxExposure = 0.18f;

        private static readonly int AshfallSkyTextureId = Shader.PropertyToID("_AshfallTex");
        private static readonly int AshfallSkyTintId = Shader.PropertyToID("_AshfallTint");
        private static readonly int AshfallSkyExposureId = Shader.PropertyToID("_AshfallExposure");
        private static readonly int AshfallSkyBlendId = Shader.PropertyToID("_AshfallBlend");

        // Материал-блендер (создаётся в Awake, если оба скайбокса — кубемапы)
        private Material _blendMaterial;
        private Material _previousSkybox;
        private Material _daySkyboxInstance;
        private Material _nightSkyboxInstance;
        private Material _activeSkyboxInstance;
        private float _dayBaseExposure = 1f;
        private float _nightBaseExposure = 1f;
        private float _dayExposure;
        private float _nightExposure;
        private float _activeExposure;
        private float _lightningSkyExposure;
        private bool _hasAshfallSkybox;
        private float _ashfallBaseExposure = 1f;
        private float _ashfallSkyExposure;

        private WorldFogRenderFeature _lastMaskedFogFeature;
        private WorldFogProfile? _weatherFog;
        private float _heavyRainLightingBlend;
        private float _ashfallLightingBlend;

        internal WorldFogProfile SceneFog => new()
        {
            Enabled = useFog,
            UseWorldMask = useMaskedFog,
            Mode = fogMode,
            MaskCenter = fogMaskCenterXZ,
            Day = new WorldFogLayer
            {
                Color = dayFogColor, StartDistance = dayFogStartDistance, EndDistance = dayFogEndDistance,
                Density = dayFogDensity, ClearRadius = fogClearRadius, TransitionWidth = fogTransitionWidth,
                GameplayPlateauStrength = plateauFogStrength, MenuPlateauStrength = menuPlateauFogStrength,
                ForestStrength = forestFogStrength, MaximumOpacity = maximumFogOpacity
            },
            Night = new WorldFogLayer
            {
                Color = nightFogColor, StartDistance = nightFogStartDistance, EndDistance = nightFogEndDistance,
                Density = nightFogDensity, ClearRadius = nightFogClearRadius, TransitionWidth = nightFogTransitionWidth,
                GameplayPlateauStrength = nightPlateauFogStrength, MenuPlateauStrength = nightMenuPlateauFogStrength,
                ForestStrength = nightForestFogStrength, MaximumOpacity = nightMaximumFogOpacity
            }
        };

        internal void SetWeatherFog(WorldFogProfile? settings) => _weatherFog = settings;

        internal float FogDayness { get; private set; } = 1f;

        internal void SetWeatherLighting(float heavyRainBlend, float ashfallBlend)
        {
            _heavyRainLightingBlend = Mathf.Clamp01(heavyRainBlend);
            _ashfallLightingBlend = Mathf.Clamp01(ashfallBlend);
        }

        private float WeatherLightMultiplier(float heavyRain, float ashfall)
        {
            return 1f + (heavyRain - 1f) * _heavyRainLightingBlend + (ashfall - 1f) * _ashfallLightingBlend;
        }

        private void Awake()
        {
            // Инициализируем кривые при старте (OnValidate не вызывается в runtime)
            if (lightIntensityCurve == null || lightIntensityCurve.keys.Length == 0)
            {
                lightIntensityCurve = new AnimationCurve(
                    new Keyframe(0f, 0f),
                    new Keyframe(0.25f, 1f),
                    new Keyframe(0.75f, 1f),
                    new Keyframe(1f, 0f)
                );
            }

            if (skyboxExposureCurve == null || skyboxExposureCurve.keys.Length == 0)
            {
                skyboxExposureCurve = new AnimationCurve(
                    new Keyframe(0f, 0.1f),
                    new Keyframe(0.25f, 1f),
                    new Keyframe(0.75f, 1f),
                    new Keyframe(1f, 0.1f)
                );
            }

            _previousSkybox = RenderSettings.skybox;
            SetupBlendMaterial();
            if (_blendMaterial == null)
            {
                if (daySkyboxMaterial != null)
                    _daySkyboxInstance = new Material(daySkyboxMaterial);
                if (nightSkyboxMaterial != null)
                    _nightSkyboxInstance = new Material(nightSkyboxMaterial);
            }
        }

        /// <summary>
        /// Пытаемся собрать материал-блендер из двух кубемап-скайбоксов.
        /// Если не получилось (например, скайбоксы 6-Sided) — работаем через резкое переключение.
        /// </summary>
        private void SetupBlendMaterial()
        {
            if (daySkyboxMaterial == null || nightSkyboxMaterial == null) return;

            Texture dayTex = GetCubemap(daySkyboxMaterial);
            Texture nightTex = GetCubemap(nightSkyboxMaterial);
            if (dayTex == null || nightTex == null)
            {
                Debug.LogWarning("[TimeLightController] Скайбоксы не являются кубемапами (_Tex) — плавный блендинг недоступен, будет резкое переключение.");
                return;
            }

            Shader blendShader = Shader.Find("Custom/Skybox/CubemapBlend");
            if (blendShader == null)
            {
                Debug.LogWarning("[TimeLightController] Шейдер Custom/Skybox/CubemapBlend не найден — будет резкое переключение.");
                return;
            }

            _blendMaterial = new Material(blendShader)
            {
                name = "SkyboxBlend (Runtime)"
            };
            _blendMaterial.SetTexture("_Tex1", dayTex);
            _blendMaterial.SetTexture("_Tex2", nightTex);

            // Копируем _Tint и _Exposure из исходных материалов,
            // чтобы яркость совпадала со встроенным Skybox/Cubemap
            CopySkyboxProperty(daySkyboxMaterial, nightSkyboxMaterial, "_Tint",
                m => m.SetColor("_TintColor", m.GetColor("_Tint")));
            CopySkyboxProperty(daySkyboxMaterial, nightSkyboxMaterial, "_Exposure",
                m => _dayBaseExposure = m.GetFloat("_Exposure"));
            CopySkyboxProperty(nightSkyboxMaterial, daySkyboxMaterial, "_Exposure",
                m => _nightBaseExposure = m.GetFloat("_Exposure"));

            if (ashfallSkyboxMaterial != null && GetCubemap(ashfallSkyboxMaterial) is Cubemap ashfallTexture)
            {
                _hasAshfallSkybox = true;
                _blendMaterial.SetTexture(AshfallSkyTextureId, ashfallTexture);
                if (ashfallSkyboxMaterial.HasProperty("_Tint"))
                    _blendMaterial.SetColor(AshfallSkyTintId, ashfallSkyboxMaterial.GetColor("_Tint"));
                if (ashfallSkyboxMaterial.HasProperty("_Exposure"))
                    _ashfallBaseExposure = ashfallSkyboxMaterial.GetFloat("_Exposure");
            }

            _dayExposure = _blendMaterial.GetFloat("_Exposure1");
            _nightExposure = _blendMaterial.GetFloat("_Exposure2");
            RenderSettings.skybox = _blendMaterial;
            Debug.Log("[TimeLightController] Плавный блендинг скайбоксов включён.");
        }

        /// <summary>Копирует свойство из основного материала (или из запасного, если в основном его нет).</summary>
        private void CopySkyboxProperty(Material primary, Material fallback, string prop, System.Action<Material> apply)
        {
            if (primary != null && primary.HasProperty(prop)) { apply(primary); return; }
            if (fallback != null && fallback.HasProperty(prop)) { apply(fallback); }
        }

        /// <summary>Достаём кубемапу из скайбокс-материала (Skybox/Cubemap использует _Tex).</summary>
        private static Texture GetCubemap(Material skyboxMat)
        {
            if (skyboxMat.HasProperty("_Tex"))
                return skyboxMat.GetTexture("_Tex");
            if (skyboxMat.HasProperty("_MainTex"))
                return skyboxMat.GetTexture("_MainTex");
            return null;
        }

        private void OnValidate()
        {
            dayFogStartDistance = Mathf.Max(0f, dayFogStartDistance);
            dayFogEndDistance = Mathf.Max(dayFogStartDistance + 0.01f, dayFogEndDistance);
            nightFogStartDistance = Mathf.Max(0f, nightFogStartDistance);
            nightFogEndDistance = Mathf.Max(nightFogStartDistance + 0.01f, nightFogEndDistance);
            dayFogDensity = Mathf.Max(0f, dayFogDensity);
            nightFogDensity = Mathf.Max(0f, nightFogDensity);
            fogClearRadius = Mathf.Max(0f, fogClearRadius);
            fogTransitionWidth = Mathf.Max(0.01f, fogTransitionWidth);
            nightFogClearRadius = Mathf.Max(0f, nightFogClearRadius);
            nightFogTransitionWidth = Mathf.Max(0.01f, nightFogTransitionWidth);

            // Настройка кривых в редакторе (дублирует Awake)
            if (lightIntensityCurve == null || lightIntensityCurve.keys.Length == 0)
            {
                lightIntensityCurve = new AnimationCurve(
                    new Keyframe(0f, 0f),
                    new Keyframe(0.25f, 1f),
                    new Keyframe(0.75f, 1f),
                    new Keyframe(1f, 0f)
                );
            }

            if (skyboxExposureCurve == null || skyboxExposureCurve.keys.Length == 0)
            {
                skyboxExposureCurve = new AnimationCurve(
                    new Keyframe(0f, 0.1f),
                    new Keyframe(0.25f, 1f),
                    new Keyframe(0.75f, 1f),
                    new Keyframe(1f, 0.1f)
                );
            }
        }

        private Quaternion GetSunRotation(float dayProgress, float elevation)
        {
            float azimuth = noonSunAzimuth + (dayProgress - 0.5f) * 360f;
            return Quaternion.Euler(elevation, azimuth, 0f);
        }

        private void LateUpdate()
        {
            if (dayLight == null)
                return;

            if (!SimWorld.TryGet(out var em, out var bag)
                || !SimWorld.TryGetGameTime(em, bag, out var gameTime)
                || gameTime.DayDuration <= 0f)
                return;

            // Доля дня: 0 = полночь, 0.25 = утро, 0.5 = полдень, 0.75 = вечер, 1 = полночь
            float dayProgress = Mathf.Repeat(gameTime.ElapsedInDay / gameTime.DayDuration, 1f);
            float dayness = Mathf.Clamp01(daylightBlendCurve.Evaluate(dayProgress));

            // 1. Дуга солнца
            float sunElevation = sunElevationCurve.Evaluate(dayProgress);
            dayLight.transform.localRotation = GetSunRotation(dayProgress, sunElevation);

            // Кривая задаёт форму дневного света; ночью сохраняется заданный минимум.
            float horizonFade = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0f, 5f, sunElevation));
            float lightBlend = dayness * horizonFade * Mathf.Clamp01(lightIntensityCurve.Evaluate(dayProgress));
            float directionalMultiplier = WeatherLightMultiplier(heavyRainDirectionalMultiplier, ashfallSunMultiplier);
            dayLight.intensity = Mathf.Lerp(nightLightIntensity, dayLightIntensity, lightBlend) * directionalMultiplier;

            if (plateauNightLight != null)
            {
                float nightLightWeight = Mathf.SmoothStep(1f, 0f, Mathf.InverseLerp(0f, 0.32f, dayness));
                float nightLightMultiplier = WeatherLightMultiplier(heavyRainNightLightMultiplier, ashfallNightLightMultiplier);
                float intensity = plateauNightLightIntensity * nightLightWeight * nightLightMultiplier;
                plateauNightLight.intensity = intensity;
                bool lightEnabled = intensity > 0f;
                if (plateauNightLight.enabled != lightEnabled)
                    plateauNightLight.enabled = lightEnabled;
            }

            if (useAmbientLighting)
            {
                // Фоновый свет независим от яркости солнца и видимого скайбокса.
                RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
                Color ambient = Color.Lerp(nightAmbientColor, dayAmbientColor, dayness);
                Color overcastTint = Color.Lerp(Color.white, heavyRainDayAmbientTint, dayness);
                Color overcastAmbient = ambient * overcastTint * heavyRainAmbientMultiplier;
                Color ashfallTint = Color.Lerp(Color.white, ashfallDayAmbientTint, dayness);
                float ashfallAmbientMultiplier = Mathf.Lerp(ashfallNightAmbientMultiplier, ashfallDayAmbientMultiplier, dayness);
                Color ashfallAmbient = ambient * ashfallTint * ashfallAmbientMultiplier;

                Color weatherAmbient = ambient + (overcastAmbient - ambient) * _heavyRainLightingBlend
                    + (ashfallAmbient - ambient) * _ashfallLightingBlend;
                weatherAmbient.a = ambient.a;
                RenderSettings.ambientLight = weatherAmbient;
            }

            // 3. Цвет солнца
            Color sunColor = GetSunColor(dayProgress, dayness);
            dayLight.color = sunColor;

            // 4. Тени: ночью нет, днём полная
            float shadowIntensity = useShadows
                ? Mathf.SmoothStep(minShadowIntensity, maxShadowIntensity, lightBlend)
                : 0f;
            dayLight.shadowStrength = shadowIntensity * WeatherLightMultiplier(heavyRainShadowMultiplier, ashfallShadowMultiplier);

            // 5. Reflection Probe — меняем intensity по времени суток
            if (useReflectionProbeIntensity)
            {
                float probeIntensity = Mathf.Lerp(nightProbeIntensity, dayProbeIntensity, dayness);
                var probes = UnityEngine.Object.FindObjectsByType<ReflectionProbe>();
                foreach (var probe in probes)
                {
                    probe.intensity = probeIntensity;
                }
            }

            // 6. Fog — отдельные параметры дня и ночи, общий переход с освещением.
            ApplyFog(dayness);

            // 7. Skybox — плавная смена материала
            ApplySkyboxMaterial(dayProgress, dayness);
        }

        private void ApplyFog(float dayness)
        {
            var menuCamera = PauseCameraSwitch.Current;
            ApplyFogForView(dayness, menuCamera != null ? menuCamera.MenuBlendProgress : 0f);
        }

        private void ApplyFogForView(float dayness, float menuBlend)
        {
            FogDayness = dayness;
            var profile = _weatherFog ?? SceneFog;
            if (_lastMaskedFogFeature != maskedFogFeature)
            {
                if (_lastMaskedFogFeature != null) _lastMaskedFogFeature.ClearFog();
                _lastMaskedFogFeature = maskedFogFeature;
            }
            bool masked = profile.UseWorldMask && maskedFogFeature != null && maskedFogFeature.IsReady;
            // The two paths are exclusive: the screen pass must receive unfogged scene colour.
            RenderSettings.fog = profile.Enabled && !masked;
            if (!profile.Enabled)
            {
                if (maskedFogFeature != null) maskedFogFeature.ClearFog();
                return;
            }

            var layer = WorldFogLayer.Lerp(profile.Night, profile.Day, dayness);
            RenderSettings.fogMode = profile.Mode;
            RenderSettings.fogColor = layer.Color;

            float start = Mathf.Max(0f, layer.StartDistance);
            float end = Mathf.Max(start + 0.01f, layer.EndDistance);
            float density = Mathf.Max(0f, layer.Density);
            RenderSettings.fogStartDistance = start;
            RenderSettings.fogEndDistance = end;
            RenderSettings.fogDensity = density;

            if (masked)
            {
                maskedFogFeature.SetFog(new WorldFogSettings
                {
                    Enabled = true,
                    Color = RenderSettings.fogColor,
                    Distance = new Vector4(start, end, density, (float)profile.Mode),
                    Mask = new Vector4(profile.MaskCenter.x, profile.MaskCenter.y,
                        Mathf.Max(0f, layer.ClearRadius), Mathf.Max(0.01f, layer.TransitionWidth)),
                    Strength = new Vector4(Mathf.Lerp(layer.GameplayPlateauStrength, layer.MenuPlateauStrength, menuBlend),
                        layer.ForestStrength, layer.MaximumOpacity, 0f)
                });
            }
            else if (maskedFogFeature != null)
            {
                maskedFogFeature.ClearFog();
            }
        }

        private void OnDisable()
        {
            SetLightningSkyExposure(0f);
            if (plateauNightLight != null)
                plateauNightLight.enabled = false;

            if (maskedFogFeature != null) maskedFogFeature.ClearFog();
            if (_lastMaskedFogFeature != null && _lastMaskedFogFeature != maskedFogFeature)
                _lastMaskedFogFeature.ClearFog();
            _lastMaskedFogFeature = null;
        }

        private void OnDestroy()
        {
            Material skybox = RenderSettings.skybox;
            if (skybox != null && (skybox == _blendMaterial || skybox == _daySkyboxInstance || skybox == _nightSkyboxInstance))
                RenderSettings.skybox = _previousSkybox;

            Destroy(_blendMaterial);
            Destroy(_daySkyboxInstance);
            Destroy(_nightSkyboxInstance);
        }

        // ==================== SKYBOX ====================
        void ApplySkyboxMaterial(float dayProgress, float dayness)
        {
            if (_blendMaterial != null)
            {
                _blendMaterial.SetFloat("_Blend", dayness);
                _dayExposure = _dayBaseExposure * daySkyboxExposure;
                if (useSkyboxExposure)
                    _dayExposure *= skyboxExposureCurve.Evaluate(dayProgress);
                _nightExposure = _nightBaseExposure * nightSkyboxExposure;
                if (_hasAshfallSkybox)
                {
                    _ashfallSkyExposure = _ashfallBaseExposure
                        * Mathf.Lerp(ashfallNightSkyboxExposure, ashfallDaySkyboxExposure, dayness);
                    _blendMaterial.SetFloat(AshfallSkyBlendId, _ashfallLightingBlend);
                }
                ApplySkyboxExposure();
                return;
            }

            bool useNight = _nightSkyboxInstance != null && (dayness < 0.5f || _daySkyboxInstance == null);
            _activeSkyboxInstance = useNight ? _nightSkyboxInstance : _daySkyboxInstance;
            if (_activeSkyboxInstance == null)
                return;

            Material source = useNight ? nightSkyboxMaterial : daySkyboxMaterial;
            if (source != null && source.HasProperty("_Exposure"))
            {
                _activeExposure = useSkyboxExposure ? skyboxExposureCurve.Evaluate(dayProgress) : source.GetFloat("_Exposure");
                ApplySkyboxExposure();
            }
            if (RenderSettings.skybox != _activeSkyboxInstance)
                RenderSettings.skybox = _activeSkyboxInstance;
        }

        internal void SetLightningSkyExposure(float boost)
        {
            if (Mathf.Approximately(_lightningSkyExposure, boost))
                return;

            _lightningSkyExposure = boost;
            ApplySkyboxExposure();
        }

        private void ApplySkyboxExposure()
        {
            if (_blendMaterial != null)
            {
                _blendMaterial.SetFloat("_Exposure1", _dayExposure + _lightningSkyExposure);
                _blendMaterial.SetFloat("_Exposure2", _nightExposure + _lightningSkyExposure);
                if (_hasAshfallSkybox)
                    _blendMaterial.SetFloat(AshfallSkyExposureId, _ashfallSkyExposure + _lightningSkyExposure);
            }
            else if (_activeSkyboxInstance != null && _activeSkyboxInstance.HasProperty("_Exposure"))
            {
                _activeSkyboxInstance.SetFloat("_Exposure", _activeExposure + _lightningSkyExposure);
            }
        }

        private Color GetSunColor(float dayProgress, float dayness)
        {
            Color twilightColor = dayProgress < 0.5f ? dawnColor : duskColor;
            // Свет успевает потеплеть, пока небо ещё сохраняет дневную яркость.
            float dayColorWeight = dayness * dayness * dayness;
            Color sunColor = Color.Lerp(twilightColor, dayColor, dayColorWeight);
            float twilightWeight = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0f, 0.35f, dayness));
            return Color.Lerp(nightColor, sunColor, twilightWeight);
        }

        // Отладочная отрисовка дуги солнца в сцене
        private void OnDrawGizmosSelected()
        {
            if (dayLight == null) return;

            Gizmos.color = new Color(1f, 0.9f, 0.5f, 0.5f);

            int segments = 64;
            Vector3 lastPos = dayLight.transform.position;

            for (int i = 0; i <= segments; i++)
            {
                float t = i / (float)segments;
                Vector3 dir = GetSunRotation(t, sunElevationCurve.Evaluate(t)) * Vector3.back;
                if (dayLight.transform.parent != null)
                    dir = dayLight.transform.parent.TransformDirection(dir);
                Vector3 pos = dayLight.transform.position + dir * 5f;

                if (i > 0)
                    Gizmos.DrawLine(lastPos, pos);

                lastPos = pos;
            }
        }
    }
}

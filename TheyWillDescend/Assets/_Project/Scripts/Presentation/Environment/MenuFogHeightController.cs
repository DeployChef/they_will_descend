using System.Reflection;
using TheyWillDescend.Presentation.Cameras;
using UnityEngine;

namespace TheyWillDescend.Presentation.Environment
{
    /// <summary>Shows volumetric fog during play in close gameplay and the pause menu.</summary>
    [ExecuteAlways]
    [DefaultExecutionOrder(100)]
    [DisallowMultipleComponent]
    public sealed class MenuFogHeightController : MonoBehaviour
    {
        [SerializeField, Tooltip("Pure Volumetric Fog component to control.")]
        private MonoBehaviour fogVolume;

        [SerializeField] private PauseCameraSwitch pauseCamera;
        [SerializeField] private RTSCameraController cameraController;

        [SerializeField, Range(0f, .3f), Tooltip("Плотность при полной видимости. Можно менять в Play Mode; переходы зума/меню применяются как множитель.")]
        private float baseDensity = .003f;
        [SerializeField, Min(1f)] private float gameplayFogHeight = 65f;
        [SerializeField, Min(1f)] private float menuFogHeight = 35f;

        [Header("Gameplay zoom visibility")]
        [SerializeField, Min(0f), Tooltip("Полная плотность на ближайшем радиусе RTS-зума.")]
        private float fullFogZoomRadius = 5.1f;
        [SerializeField, Min(0f), Tooltip("На этом радиусе и дальше объёмный туман полностью выключен. Меню имеет приоритет.")]
        private float fogOffZoomRadius = 6.5f;

        [SerializeField, Min(0f), Tooltip("Время мягкого появления тумана при приближении, в секундах.")]
        private float zoomFadeInTime = 1.2f;
        [SerializeField, Min(0f), Tooltip("Время затухания тумана при отдалении, в секундах.")]
        private float zoomFadeOutTime = .7f;

        [Header("Plateau fog mask")]
        [SerializeField] private Shader plateauFogShader;
        [SerializeField, Tooltip("Регулирует плотность объёмного тумана по расстоянию от центра плато в плоскости XZ.")]
        private bool usePlateauMask;
        [SerializeField] private Vector2 plateauCenterXZ;
        [SerializeField, Min(0f), Tooltip("До этого радиуса действует плотность тумана на плато.")]
        private float plateauStartRadius = 120f;
        [SerializeField, Min(0f), Tooltip("На этом радиусе и дальше действует плотность тумана снаружи.")]
        private float plateauEndRadius = 220f;
        [SerializeField, Range(0f, 2f)] private float gameplayPlateauStrength;
        [SerializeField, Range(0f, 2f)] private float menuPlateauStrength;
        [SerializeField, Range(0f, 2f)] private float outsidePlateauStrength = 1f;

        private static readonly int PlateauMaskId = Shader.PropertyToID("_PlateauFogMask");
        private static readonly int PlateauStrengthId = Shader.PropertyToID("_PlateauFogStrength");
        private static readonly int CullModeId = Shader.PropertyToID("_CullMode");

        private FieldInfo _heightField;
        private FieldInfo _densityField;
        private FieldInfo _fogColorField;
        private FieldInfo _ambientColorField;
        private Material[] _volumeMaterials;
        private MethodInfo _updateMaterial;
        private Shader _originalFogShader;
        private MonoBehaviour _boundVolume;
        private float _originalHeight;
        private float _originalDensity;
        private float _lastAppliedHeight;
        private float _lastAppliedDensity;
        private Color _originalFogColor;
        private Color _originalAmbientColor;
        private Color _lastFogColor;
        private Color _lastAmbientColor;
        private bool _originalEnabled;
        private bool _hasBinding;
        private float _gameplayVisibility;
        private bool _visibilityInitialized;
        private VolumetricFogProfile? _weatherFog;
        private VolumetricFogTint _weatherFogTint;
        private TimeLightController _timeLight;

        internal VolumetricFogProfile SceneFog => new()
        {
            Density = baseDensity,
            GameplayHeight = gameplayFogHeight,
            MenuHeight = menuFogHeight,
            FullFogZoomRadius = fullFogZoomRadius,
            FogOffZoomRadius = fogOffZoomRadius,
            ZoomFadeInTime = zoomFadeInTime,
            ZoomFadeOutTime = zoomFadeOutTime,
            UsePlateauMask = usePlateauMask,
            PlateauCenter = plateauCenterXZ,
            PlateauStartRadius = plateauStartRadius,
            PlateauEndRadius = plateauEndRadius,
            GameplayPlateauStrength = gameplayPlateauStrength,
            MenuPlateauStrength = menuPlateauStrength,
            OutsidePlateauStrength = outsidePlateauStrength
        };

        internal void SetWeatherFog(VolumetricFogProfile? settings, VolumetricFogTint tint = default,
            TimeLightController timeLight = null)
        {
            _weatherFog = settings;
            _weatherFogTint = tint;
            _timeLight = timeLight;
        }

        private void OnEnable()
        {
            if (!Application.IsPlaying(gameObject))
            {
                DisableEditModeFog();
                return;
            }

            // This controller owns the enabled state: the volume stays disabled in
            // the saved scene and is activated only for the running game.
            if (fogVolume != null)
                fogVolume.enabled = true;

            // Wait until LateUpdate so the RTS camera has initialized its zoom in Start.
            BindVolume();
        }

        private void DisableEditModeFog()
        {
            if (fogVolume != null && fogVolume.enabled)
                fogVolume.enabled = false;
        }

        private bool BindVolume()
        {
            if (_hasBinding)
                return _boundVolume != null;

            // The optional package exposes no height setter. Cache its serialized field once;
            // keep vendor source and the Presentation assembly's dependencies unchanged.
            if (fogVolume == null || fogVolume.GetType().FullName != "BKPureNature.PureVolumetricFog")
            {
                Debug.LogWarning("Menu fog height requires a Pure Volumetric Fog reference.", this);
                return false;
            }

            _heightField = fogVolume.GetType().GetField("groundFogHeight",
                BindingFlags.Instance | BindingFlags.NonPublic);
            _densityField = fogVolume.GetType().GetField("density",
                BindingFlags.Instance | BindingFlags.NonPublic);
            if (_heightField == null || _heightField.FieldType != typeof(float)
                || _densityField == null || _densityField.FieldType != typeof(float))
            {
                Debug.LogWarning("Pure Volumetric Fog height API changed; menu height control is unavailable.", this);
                return false;
            }

            _boundVolume = fogVolume;
            const BindingFlags volumeMembers = BindingFlags.Instance | BindingFlags.NonPublic;
            var fogColorField = fogVolume.GetType().GetField("fogColor", volumeMembers);
            var ambientColorField = fogVolume.GetType().GetField("ambientColor", volumeMembers);
            if (fogColorField?.FieldType == typeof(Color) && ambientColorField?.FieldType == typeof(Color))
            {
                _fogColorField = fogColorField;
                _ambientColorField = ambientColorField;
                _lastFogColor = _originalFogColor = (Color)_fogColorField.GetValue(_boundVolume);
                _lastAmbientColor = _originalAmbientColor = (Color)_ambientColorField.GetValue(_boundVolume);
            }

            _volumeMaterials = fogVolume.GetType().GetField("_materials", volumeMembers)?.GetValue(fogVolume) as Material[];
            _updateMaterial = fogVolume.GetType().GetMethod("UpdateMaterial", volumeMembers);
            if (plateauFogShader != null && (_volumeMaterials == null || _updateMaterial == null))
                Debug.LogWarning("Pure Volumetric Fog material API changed; plateau fog masking is unavailable.", this);

            _originalHeight = (float)_heightField.GetValue(_boundVolume);
            _originalDensity = (float)_densityField.GetValue(_boundVolume);
            _originalEnabled = _boundVolume.enabled;
            _lastAppliedHeight = _originalHeight;
            _lastAppliedDensity = _originalDensity;
            _hasBinding = true;
            return true;
        }

        private void LateUpdate()
        {
            if (!Application.IsPlaying(gameObject))
            {
                DisableEditModeFog();
                return;
            }

            if (_hasBinding && _boundVolume != null)
                ApplyFogForView(cameraController != null ? cameraController.CurrentZoomRadius : (_weatherFog ?? SceneFog).FullFogZoomRadius,
                    pauseCamera != null ? pauseCamera.MenuBlendProgress : 0f, Time.unscaledDeltaTime);
        }

        private void ApplyFogForView(float zoomRadius, float menuBlend, float deltaTime)
        {
            if (!_hasBinding || _boundVolume == null)
                return;

            var profile = _weatherFog ?? SceneFog;
            float height = Mathf.Lerp(Mathf.Max(1f, profile.GameplayHeight),
                Mathf.Max(1f, profile.MenuHeight), Mathf.Clamp01(menuBlend));
            // The package uploads this field in its regular material update.
            if (!Mathf.Approximately(_lastAppliedHeight, height))
            {
                _heightField.SetValue(_boundVolume, height);
                _lastAppliedHeight = height;
            }

            float end = Mathf.Max(profile.FullFogZoomRadius + .01f, profile.FogOffZoomRadius);
            float closeWeight = 1f - Mathf.SmoothStep(0f, 1f,
                Mathf.InverseLerp(profile.FullFogZoomRadius, end, zoomRadius));
            if (!_visibilityInitialized)
            {
                _gameplayVisibility = closeWeight;
                _visibilityInitialized = true;
            }

            // RTS zoom crosses the visibility band in a fraction of a second.
            // Rate-limit its contribution independently of camera speed and frame rate;
            // keep the menu's own Cinemachine blend unchanged.
            float fadeTime = closeWeight > _gameplayVisibility ? profile.ZoomFadeInTime : profile.ZoomFadeOutTime;
            _gameplayVisibility = fadeTime <= 0f ? closeWeight : Mathf.MoveTowards(
                _gameplayVisibility, closeWeight, Mathf.Max(0f, deltaTime) / fadeTime);
            float gameplayVisibility = Mathf.SmoothStep(0f, 1f, _gameplayVisibility);
            float visibility = Mathf.Lerp(gameplayVisibility, 1f, Mathf.Clamp01(menuBlend));
            float fullDensity = Mathf.Clamp(profile.Density, 0f, .3f);
            bool showFog = _originalEnabled && visibility > .0001f && fullDensity > 0f;
            float density = showFog ? fullDensity * visibility : 0f;
            if (!Mathf.Approximately(_lastAppliedDensity, density))
            {
                _densityField.SetValue(_boundVolume, density);
                _lastAppliedDensity = density;
            }

            ApplyWeatherFogTint(_weatherFogTint);

            // No active volume means the package skips enqueuing its raymarch pass.
            // Re-enable only on a visibility transition, after setting height/density.
            if (_boundVolume.enabled != showFog)
                _boundVolume.enabled = showFog;
            if (showFog)
                ApplyPlateauMask(profile, menuBlend);
        }

        private void ApplyWeatherFogTint(VolumetricFogTint tint)
        {
            if (_fogColorField == null || (tint.Weight == 0f && _lastFogColor == _originalFogColor
                                          && _lastAmbientColor == _originalAmbientColor))
                return;

            float dayness = _timeLight != null ? _timeLight.FogDayness : 1f;
            Color fog = tint.Apply(_originalFogColor, dayness);
            Color ambient = tint.Apply(_originalAmbientColor, dayness);
            if (fog != _lastFogColor)
            {
                _fogColorField.SetValue(_boundVolume, fog);
                _lastFogColor = fog;
            }
            if (ambient != _lastAmbientColor)
            {
                _ambientColorField.SetValue(_boundVolume, ambient);
                _lastAmbientColor = ambient;
            }
        }

        private void ApplyPlateauMask(VolumetricFogProfile profile, float menuBlend)
        {
            if (_volumeMaterials == null || _updateMaterial == null)
                return;

            if (!profile.UsePlateauMask || plateauFogShader == null || !plateauFogShader.isSupported)
            {
                RestoreFogShader();
                return;
            }

            float start = Mathf.Max(0f, profile.PlateauStartRadius);
            float end = Mathf.Max(start + .01f, profile.PlateauEndRadius);
            float inside = Mathf.Lerp(profile.GameplayPlateauStrength, profile.MenuPlateauStrength, Mathf.Clamp01(menuBlend));
            var mask = new Vector4(profile.PlateauCenter.x, profile.PlateauCenter.y, start, end);
            var strengths = new Vector4(inside, profile.OutsidePlateauStrength, 0f, 0f);
            bool shaderChanged = false;
            foreach (var material in _volumeMaterials)
            {
                if (material == null) continue;
                if (material.shader != plateauFogShader)
                {
                    _originalFogShader = material.shader;
                    SetFogShader(material, plateauFogShader);
                    shaderChanged = true;
                }
                material.SetVector(PlateauMaskId, mask);
                material.SetVector(PlateauStrengthId, strengths);
            }

            if (shaderChanged)
                _updateMaterial.Invoke(_boundVolume, null);
        }

        private void RestoreFogShader()
        {
            if (_originalFogShader == null) return;

            bool shaderChanged = false;
            foreach (var material in _volumeMaterials)
            {
                if (material == null || material.shader == _originalFogShader) continue;
                SetFogShader(material, _originalFogShader);
                shaderChanged = true;
            }

            if (shaderChanged)
                _updateMaterial.Invoke(_boundVolume, null);
            _originalFogShader = null;
        }

        private static void SetFogShader(Material material, Shader shader)
        {
            float cullMode = material.GetFloat(CullModeId);
            material.shader = shader;
            material.SetFloat(CullModeId, cullMode);
        }

        private void OnDisable()
        {
            if (_hasBinding && _boundVolume != null)
            {
                _heightField.SetValue(_boundVolume, _originalHeight);
                _densityField.SetValue(_boundVolume, _originalDensity);
                ApplyWeatherFogTint(default);
                RestoreFogShader();
                _boundVolume.enabled = Application.IsPlaying(gameObject) && _originalEnabled;
            }

            if (!Application.IsPlaying(gameObject))
                DisableEditModeFog();

            _hasBinding = false;
            _boundVolume = null;
            _heightField = null;
            _densityField = null;
            _fogColorField = null;
            _ambientColorField = null;
            _volumeMaterials = null;
            _updateMaterial = null;
            _originalFogShader = null;
            _visibilityInitialized = false;
            _gameplayVisibility = 0f;
        }
    }
}

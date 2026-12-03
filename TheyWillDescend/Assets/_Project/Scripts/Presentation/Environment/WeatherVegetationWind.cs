using System;
using UnityEngine;

namespace TheyWillDescend.Presentation.Environment
{
    [Serializable]
    internal sealed class WeatherVegetationWind
    {
        private static readonly int TreeOverrideId = Shader.PropertyToID("_TwdTreeWindOverride");
        private static readonly int TreeMotionId = Shader.PropertyToID("_TwdTreeWindMotion");
        private static readonly int TreeBendId = Shader.PropertyToID("_TwdTreeWindBend");
        private static readonly int TreeTimeId = Shader.PropertyToID("_TwdTreeWindTime");

        [Header("Tree Wind (Bark, Leaves and Shadow)")]
        [SerializeField] private bool useTreeWindProfiles;
        [SerializeField] private TreeWindSettings normalTreeWind = new()
        {
            Enabled = true, WindStrength = 0.65f, WindSpeed = 0.7f, WindDirection = 25f,
            DirectionVariation = 9f, GustStrength = 0.4f, TreeSwaySpeed = 0.65f,
            TrunkBend = 1f, BranchSway = 1f, LeafFlutter = 7.9f, LeafFlutterSpeed = 2f, WindPreviewTime = -1f
        };
        [SerializeField] private TreeWindSettings strongTreeWind = new()
        {
            Enabled = true, WindStrength = 2.6f, WindSpeed = 1.1f, WindDirection = 25f,
            DirectionVariation = 20f, GustStrength = 0.75f, TreeSwaySpeed = 0.85f,
            TrunkBend = 1f, BranchSway = 1f, LeafFlutter = 9f, LeafFlutterSpeed = 2f, WindPreviewTime = -1f
        };

        [Header("Point Grass Wind")]
        [SerializeField] private bool usePointGrassWindProfiles;
        [SerializeField] private PointGrassWindController.WindSettings normalGrassWind = new()
        {
            WindScale = 0.13f, NoiseRange = new Vector2(1f, 3f),
            WindDirection = new Vector3(0.65f, 0f, 0.35f), WindScroll = new Vector3(0.3f, 0f, 0.08f)
        };
        [SerializeField] private PointGrassWindController.WindSettings strongGrassWind = new()
        {
            WindScale = 0.13f, NoiseRange = new Vector2(1f, 3f),
            WindDirection = new Vector3(1.3f, 0f, 0.7f), WindScroll = new Vector3(0.6f, 0f, 0.16f)
        };

        [NonSerialized] private Vector3 _treeTime;
        [NonSerialized] private bool _treeOverrideActive;

        [Serializable]
        private struct TreeWindSettings
        {
            public bool Enabled;
            [Range(0f, 8f)] public float WindStrength;
            [Min(0f)] public float WindSpeed;
            [Range(0f, 360f), Tooltip("Shared world wind heading for trees, point grass and rain. 0 is +X, 90 is +Z.")]
            public float WindDirection;
            [Range(0f, 120f)] public float DirectionVariation;
            [Range(0f, 1f)] public float GustStrength;
            [Min(0f)] public float TreeSwaySpeed;
            [Range(0f, 25f)] public float TrunkBend;
            [Range(0f, 20f)] public float BranchSway;
            [Range(0f, 45f)] public float LeafFlutter;
            [Min(0f)] public float LeafFlutterSpeed;
            public float WindPhaseOffset;
            [Min(-1f), Tooltip("-1 plays the animation. A non-negative value previews that time in seconds.")]
            public float WindPreviewTime;
        }

        public float GetWindDirectionDegrees(float blend) =>
            Mathf.LerpAngle(normalTreeWind.WindDirection, strongTreeWind.WindDirection, blend);

        public void Apply(float blend, float fallbackMultiplier, float directionDegrees, Vector2 direction,
            PointGrassWindController grass, float deltaTime)
        {
            if (_treeOverrideActive != useTreeWindProfiles)
            {
                _treeOverrideActive = useTreeWindProfiles;
                Shader.SetGlobalFloat(TreeOverrideId, _treeOverrideActive ? 1f : 0f);
            }
            if (_treeOverrideActive)
                ApplyTreeWind(blend, directionDegrees, deltaTime);

            if (grass == null)
                return;

            if (usePointGrassWindProfiles)
            {
                grass.SetWeatherWindSettings(new PointGrassWindController.WindSettings
                {
                    WindScale = Mathf.Lerp(normalGrassWind.WindScale, strongGrassWind.WindScale, blend),
                    NoiseRange = Vector2.Lerp(normalGrassWind.NoiseRange, strongGrassWind.NoiseRange, blend),
                    WindDirection = AlignHorizontalWind(
                        Vector3.Lerp(normalGrassWind.WindDirection, strongGrassWind.WindDirection, blend), direction),
                    WindScroll = AlignHorizontalWind(
                        Vector3.Lerp(normalGrassWind.WindScroll, strongGrassWind.WindScroll, blend), direction)
                });
            }
            else
            {
                grass.SetWeatherWindMultiplier(fallbackMultiplier);
            }
        }

        private static Vector3 AlignHorizontalWind(Vector3 authored, Vector2 direction)
        {
            float strength = new Vector2(authored.x, authored.z).magnitude;
            return new Vector3(direction.x * strength, authored.y, direction.y * strength);
        }

        private void ApplyTreeWind(float blend, float directionDegrees, float deltaTime)
        {
            var normal = normalTreeWind;
            var strong = strongTreeWind;
            float speed = Mathf.Lerp(normal.WindSpeed, strong.WindSpeed, blend);
            var timeScale = new Vector3(speed,
                speed * Mathf.Lerp(normal.TreeSwaySpeed, strong.TreeSwaySpeed, blend),
                speed * Mathf.Lerp(normal.LeafFlutterSpeed, strong.LeafFlutterSpeed, blend));
            _treeTime += timeScale * deltaTime;
            float preview = blend < 0.5f ? normal.WindPreviewTime : strong.WindPreviewTime;

            Shader.SetGlobalVector(TreeMotionId, new Vector4(
                Mathf.Lerp(normal.Enabled ? normal.WindStrength : 0f, strong.Enabled ? strong.WindStrength : 0f, blend),
                directionDegrees,
                Mathf.Lerp(normal.DirectionVariation, strong.DirectionVariation, blend),
                Mathf.Lerp(normal.GustStrength, strong.GustStrength, blend)));
            Shader.SetGlobalVector(TreeBendId, new Vector4(
                Mathf.Lerp(normal.TrunkBend, strong.TrunkBend, blend),
                Mathf.Lerp(normal.BranchSway, strong.BranchSway, blend),
                Mathf.Lerp(normal.LeafFlutter, strong.LeafFlutter, blend),
                Mathf.Lerp(normal.WindPhaseOffset, strong.WindPhaseOffset, blend)));
            Shader.SetGlobalVector(TreeTimeId, preview >= 0f ? timeScale * preview : _treeTime);
        }

        public void Reset()
        {
            _treeOverrideActive = false;
            Shader.SetGlobalFloat(TreeOverrideId, 0f);
        }
    }
}

using System;
using UnityEngine;

namespace TheyWillDescend.Presentation.Environment
{
    [CreateAssetMenu(menuName = "They Will Descend/Weather/Fog Preset", fileName = "FogPreset")]
    public sealed class WeatherFogPreset : ScriptableObject
    {
        [SerializeField] private WorldFogProfile worldFog;
        [SerializeField] private VolumetricFogProfile volumetricFog;

        internal WeatherFogSettings Settings => new(worldFog, volumetricFog);
    }

    internal readonly struct WeatherFogSettings
    {
        public readonly WorldFogProfile World;
        public readonly VolumetricFogProfile Volumetric;
        public readonly VolumetricFogTint VolumetricTint;

        public WeatherFogSettings(WorldFogProfile world, VolumetricFogProfile volumetric,
            VolumetricFogTint volumetricTint = default)
        {
            World = world;
            Volumetric = volumetric;
            VolumetricTint = volumetricTint;
        }

        public WeatherFogSettings WithWorldFogTint(float weight) =>
            new(World, Volumetric, new VolumetricFogTint(World, weight));

        public static WeatherFogSettings Lerp(WeatherFogSettings from, WeatherFogSettings to, float weight)
        {
            if (weight <= 0f) return from;
            if (weight >= 1f) return to;

            // A dense fog contributes more of the visible color during a transition.
            float fromDensity = Mathf.Clamp(from.Volumetric.Density, 0f, .3f) * (1f - weight);
            float toDensity = Mathf.Clamp(to.Volumetric.Density, 0f, .3f) * weight;
            float totalDensity = fromDensity + toDensity;
            float tintWeight = totalDensity > 0f ? toDensity / totalDensity : weight;
            return new WeatherFogSettings(WorldFogProfile.Lerp(from.World, to.World, weight),
                VolumetricFogProfile.Lerp(from.Volumetric, to.Volumetric, weight),
                VolumetricFogTint.Lerp(from.VolumetricTint, to.VolumetricTint, tintWeight));
        }
    }

    internal readonly struct VolumetricFogTint
    {
        // Premultiplied by Weight so untinted profiles blend from the volume's own color.
        private readonly Color _day;
        private readonly Color _night;
        public readonly float Weight;

        public VolumetricFogTint(WorldFogProfile world, float weight)
            : this(world.Day.Color * weight, world.Night.Color * weight, weight) { }

        private VolumetricFogTint(Color day, Color night, float weight)
        {
            _day = day;
            _night = night;
            Weight = weight;
        }

        public Color Apply(Color baseColor, float dayness) =>
            baseColor * (1f - Weight) + Color.Lerp(_night, _day, dayness);

        public static VolumetricFogTint Lerp(VolumetricFogTint from, VolumetricFogTint to, float weight) =>
            new(Color.Lerp(from._day, to._day, weight), Color.Lerp(from._night, to._night, weight),
                Mathf.Lerp(from.Weight, to.Weight, weight));
    }

    [Serializable]
    internal struct WorldFogProfile
    {
        public bool Enabled;
        public bool UseWorldMask;
        public FogMode Mode;
        public Vector2 MaskCenter;
        public WorldFogLayer Day;
        public WorldFogLayer Night;

        public static WorldFogProfile Lerp(WorldFogProfile from, WorldFogProfile to, float weight)
        {
            return new WorldFogProfile
            {
                Enabled = weight < 0.5f ? from.Enabled : to.Enabled,
                UseWorldMask = weight < 0.5f ? from.UseWorldMask : to.UseWorldMask,
                Mode = weight < 0.5f ? from.Mode : to.Mode,
                MaskCenter = Vector2.Lerp(from.MaskCenter, to.MaskCenter, weight),
                Day = WorldFogLayer.Lerp(from.Day, to.Day, weight),
                Night = WorldFogLayer.Lerp(from.Night, to.Night, weight)
            };
        }
    }

    [Serializable]
    internal struct WorldFogLayer
    {
        [ColorUsage(false)] public Color Color;
        [Min(0f), Tooltip("Linear fog only")] public float StartDistance;
        [Min(0.01f), Tooltip("Linear fog only")] public float EndDistance;
        [Min(0f), Tooltip("Exponential fog only")] public float Density;
        [Min(0f)] public float ClearRadius;
        [Min(0.01f)] public float TransitionWidth;
        [Range(0f, 1f)] public float GameplayPlateauStrength;
        [Range(0f, 1f)] public float MenuPlateauStrength;
        [Range(0f, 2f)] public float ForestStrength;
        [Range(0f, 1f)] public float MaximumOpacity;

        public static WorldFogLayer Lerp(WorldFogLayer from, WorldFogLayer to, float weight)
        {
            return new WorldFogLayer
            {
                Color = Color.Lerp(from.Color, to.Color, weight),
                StartDistance = Mathf.Lerp(from.StartDistance, to.StartDistance, weight),
                EndDistance = Mathf.Lerp(from.EndDistance, to.EndDistance, weight),
                Density = Mathf.Lerp(from.Density, to.Density, weight),
                ClearRadius = Mathf.Lerp(from.ClearRadius, to.ClearRadius, weight),
                TransitionWidth = Mathf.Lerp(from.TransitionWidth, to.TransitionWidth, weight),
                GameplayPlateauStrength = Mathf.Lerp(from.GameplayPlateauStrength, to.GameplayPlateauStrength, weight),
                MenuPlateauStrength = Mathf.Lerp(from.MenuPlateauStrength, to.MenuPlateauStrength, weight),
                ForestStrength = Mathf.Lerp(from.ForestStrength, to.ForestStrength, weight),
                MaximumOpacity = Mathf.Lerp(from.MaximumOpacity, to.MaximumOpacity, weight)
            };
        }
    }

    [Serializable]
    internal struct VolumetricFogProfile
    {
        [Range(0f, 0.3f)] public float Density;
        [Min(1f)] public float GameplayHeight;
        [Min(1f)] public float MenuHeight;

        [Header("Gameplay Zoom Visibility")]
        [Min(0f)] public float FullFogZoomRadius;
        [Min(0f)] public float FogOffZoomRadius;
        [Min(0f)] public float ZoomFadeInTime;
        [Min(0f)] public float ZoomFadeOutTime;

        [Header("Plateau Mask")]
        public bool UsePlateauMask;
        public Vector2 PlateauCenter;
        [Min(0f)] public float PlateauStartRadius;
        [Min(0f)] public float PlateauEndRadius;
        [Range(0f, 2f)] public float GameplayPlateauStrength;
        [Range(0f, 2f)] public float MenuPlateauStrength;
        [Range(0f, 2f)] public float OutsidePlateauStrength;

        public static VolumetricFogProfile Lerp(VolumetricFogProfile from, VolumetricFogProfile to, float weight)
        {
            return new VolumetricFogProfile
            {
                Density = Mathf.Lerp(from.Density, to.Density, weight),
                GameplayHeight = Mathf.Lerp(from.GameplayHeight, to.GameplayHeight, weight),
                MenuHeight = Mathf.Lerp(from.MenuHeight, to.MenuHeight, weight),
                FullFogZoomRadius = Mathf.Lerp(from.FullFogZoomRadius, to.FullFogZoomRadius, weight),
                FogOffZoomRadius = Mathf.Lerp(from.FogOffZoomRadius, to.FogOffZoomRadius, weight),
                ZoomFadeInTime = Mathf.Lerp(from.ZoomFadeInTime, to.ZoomFadeInTime, weight),
                ZoomFadeOutTime = Mathf.Lerp(from.ZoomFadeOutTime, to.ZoomFadeOutTime, weight),
                UsePlateauMask = weight < 0.5f ? from.UsePlateauMask : to.UsePlateauMask,
                PlateauCenter = Vector2.Lerp(from.PlateauCenter, to.PlateauCenter, weight),
                PlateauStartRadius = Mathf.Lerp(from.PlateauStartRadius, to.PlateauStartRadius, weight),
                PlateauEndRadius = Mathf.Lerp(from.PlateauEndRadius, to.PlateauEndRadius, weight),
                GameplayPlateauStrength = Mathf.Lerp(from.GameplayPlateauStrength, to.GameplayPlateauStrength, weight),
                MenuPlateauStrength = Mathf.Lerp(from.MenuPlateauStrength, to.MenuPlateauStrength, weight),
                OutsidePlateauStrength = Mathf.Lerp(from.OutsidePlateauStrength, to.OutsidePlateauStrength, weight)
            };
        }
    }
}

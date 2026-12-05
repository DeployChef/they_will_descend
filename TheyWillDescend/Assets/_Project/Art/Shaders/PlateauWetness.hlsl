#ifndef TWD_PLATEAU_WETNESS_INCLUDED
#define TWD_PLATEAU_WETNESS_INCLUDED

#if !defined(SHADERGRAPH_PREVIEW) && defined(SHADERPASS) && \
    (SHADERPASS == SHADERPASS_FORWARD || SHADERPASS == SHADERPASS_FORWARDONLY || SHADERPASS == SHADERPASS_GBUFFER)
#define TWD_PLATEAU_DIRECT_LIGHTING
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
#endif

float _TwdPlateauWetness;
float4 _TwdPlateauRainRipples;
float _TwdPlateauAshDeposit;

float PlateauWetnessHash(float2 cell)
{
    float3 hash = frac(float3(cell.xyx) * 0.1031);
    hash += dot(hash, hash.yzx + 33.33);
    return frac((hash.x + hash.y) * hash.z);
}

float PlateauWetnessNoise(float2 position)
{
    float2 cell = floor(position);
    float2 blend = frac(position);
    blend = blend * blend * (3.0 - 2.0 * blend);
    float lower = lerp(PlateauWetnessHash(cell), PlateauWetnessHash(cell + float2(1.0, 0.0)), blend.x);
    float upper = lerp(PlateauWetnessHash(cell + float2(0.0, 1.0)), PlateauWetnessHash(cell + 1.0), blend.x);
    return lerp(lower, upper, blend.y);
}

void ApplyPlateauAshDeposit(inout float3 color, inout float smoothness, float2 positionXZ,
    float surfaceUp, float soil, float exposedGround, float3 tint, float coverage, float patchSize,
    float seed, float opacity, UnityTexture2D pattern)
{
    float deposit = saturate(_TwdPlateauAshDeposit);
    [branch] if (deposit <= 0.0 || coverage <= 0.0 || opacity <= 0.0)
        return;

    float slopeWeight = smoothstep(0.55, 0.90, surfaceUp);
    float soilWeight = lerp(0.25, 1.0, soil);
    float2 seedOffset = frac(round(seed) * float2(0.13787, 0.17923));
    float2 rotated = mul(float2x2(0.875, -0.484, 0.484, 0.875), positionXZ);
    float2 uv = rotated / (8.0 * max(patchSize, 0.1)) + seedOffset;
    // Red is the warped patch outline. Green breaks up the edges and the interior.
    float2 field = SAMPLE_TEXTURE2D(pattern.tex, pattern.samplerstate, uv).rg;
    float outline = field.x + (field.y - 0.5) * 0.14;
    float threshold = lerp(1.065, 0.16, deposit * saturate(coverage));
    float patches = smoothstep(threshold - 0.030, threshold + 0.036, outline);
    float thickness = lerp(0.50, 1.0, field.y);
    float weight = patches * thickness * slopeWeight * soilWeight * exposedGround
        * smoothstep(0.0, 0.20, deposit) * saturate(opacity);

    float3 ashColor = tint * lerp(0.78, 1.16, field.y);
    color = lerp(color, lerp(ashColor, color, 0.33), weight);
    smoothness = lerp(smoothness, min(smoothness, 0.10), weight);
}

float3 PlateauRainRippleLayer(float2 grid, float time, float density, float antialias, float minSizeRatio)
{
    float2 cell = floor(grid);
    float clock = time + PlateauWetnessHash(cell + float2(9.7, 23.8));
    float age = frac(clock);
    float2 drop = cell + floor(clock) * float2(13.13, 7.61);
    float selection = PlateauWetnessHash(drop + float2(31.5, 4.1));
    float active = smoothstep(selection - 0.045, selection + 0.045, density);
    float life = smoothstep(0.0, 0.14, age) * (1.0 - smoothstep(0.40, 1.0, age));
    float2 center = lerp(0.35, 0.65, float2(PlateauWetnessHash(drop),
        PlateauWetnessHash(drop + float2(6.7, 14.2))));
    float2 offset = frac(grid) - center;
    float distance = length(offset);
    float sizeRatio = lerp(minSizeRatio, 1.0, PlateauWetnessHash(drop + float2(17.3, 29.4)));
    float radius = lerp(0.028, 0.30, age) * sizeRatio;
    float lineWidth = lerp(0.45, 1.0, sizeRatio);
    float edge = distance - radius;
    float crest = 1.0 - smoothstep(antialias, 0.024 * lineWidth + antialias, abs(edge));
    float trough = 1.0 - smoothstep(antialias, 0.03 * lineWidth + antialias, abs(edge + 0.043 * sizeRatio));
    float wave = (crest - trough * 0.62) * active * life;
    return float3(offset / max(distance, 0.001) * wave, wave);
}

float3 PlateauRainRipples(float2 positionXZ, float waterMask, float minDiameter, float maxDiameter,
    float density, float strength, UnityTexture2DArray field)
{
#if defined(SHADER_STAGE_FRAGMENT) && (!defined(SHADERPASS) || \
    (SHADERPASS != SHADERPASS_DEPTHNORMALS && SHADERPASS != SHADERPASS_DEPTHNORMALSONLY))
    float rain = saturate(_TwdPlateauRainRipples.x);
    [branch] if (rain <= 0.0 || density <= 0.0 || strength <= 0.0)
        return 0.0;

    float largestDiameter = max(max(minDiameter, maxDiameter), 0.1);
    float chance = saturate(density * lerp(0.27, 1.0, rain));
    float time = _TwdPlateauRainRipples.y;
#if defined(_BAKED_RAIN_RIPPLE_FIELD)
    // The flipbook contains eight cells per tile and 64 frames per four-second loop.
    float2 uv = positionXZ * (0.60 / (8.0 * largestDiameter));
    float2 dx = ddx(uv);
    float2 dy = ddy(uv);
    [branch] if (waterMask <= 0.005)
        return 0.0;

    float frame = floor(frac(time * 0.25) * 64.0);
    float4 wave = SAMPLE_TEXTURE2D_ARRAY_GRAD(field.tex, field.samplerstate, uv, frame, dx, dy);

    // RGB encodes signed X/Z slopes and wave height. Alpha selects the active rings by density.
    float weight = smoothstep(wave.a - 0.045, wave.a + 0.045, chance);
    float3 ripples = (wave.rgb * 255.0 - 128.0) * (weight * (1.75 / 127.0));
#else
    float smallestDiameter = max(min(minDiameter, maxDiameter), 0.1);
    float minSizeRatio = smallestDiameter / largestDiameter;
    float gridSize = largestDiameter / 0.60;
    float2 grid = positionXZ / gridSize;
    float antialias = clamp(max(length(ddx(grid)), length(ddy(grid))) * 0.55, 0.004, 0.048);
    [branch] if (waterMask <= 0.005)
        return 0.0;

    float3 ripples = PlateauRainRippleLayer(grid, time * 1.25, chance, antialias, minSizeRatio);
    ripples += PlateauRainRippleLayer(grid + float2(33.17, 61.39), time * 1.53,
        chance * 0.75, antialias, minSizeRatio) * 0.75;
#endif
    return ripples * waterMask * strength * smoothstep(0.0, 0.16, rain);
#else
    return 0.0;
#endif
}

void PlateauWetness_float(float3 DryColor, float DrySmoothness, float SoilMask, float3 PositionWS,
    float Darkening, float WetSmoothness, float WetSpecularStrength,
    float DampSmoothness, float WetPatchSize, float PuddleCoverage, float DampSpecularStrength,
    float LightRainPuddleSize, float LightRainPuddleAmount, float WetPatchSeed,
    float RainRippleStrength, float RainRippleMinSize, float RainRippleMaxSize, float RainRippleDensity,
    UnityTexture2DArray RainRippleField, float3 AshTint, float AshCoverage, float AshPatchSize, float AshSeed,
    float3 GeometryNormalWS, float AshOpacity, UnityTexture2D AshPattern,
    out float3 Color, out float Smoothness, out float3 Specular, out float3 RippleNormalWS)
{
    float wetness = saturate(_TwdPlateauWetness);
    float soil = saturate(SoilMask);
    float2 seedOffset = frac(round(WetPatchSeed) * float2(0.1031, 0.11369)) * 97.0;
    float2 patchPosition = PositionWS.xz / max(WetPatchSize, 0.1) + float2(14.2, 9.7) + seedOffset;
    float broadPatches = PlateauWetnessNoise(patchPosition);
    float finePatches = PlateauWetnessNoise(patchPosition * 3.4 + float2(3.2, 5.1));
    float wetField = lerp(broadPatches, finePatches, 0.24);

    float patch = smoothstep(0.26, 0.69, wetField);
    float soilMoisture = lerp(0.28, 1.0, soil);
    float moistureRetention = soilMoisture * lerp(0.20, 1.0, patch);
    float damp = wetness * moistureRetention;

    float coverage = saturate(PuddleCoverage);
    float threshold = lerp(0.92, 0.44, coverage);
    float puddleField = lerp(broadPatches, finePatches, 0.32);
    float puddle = smoothstep(threshold - 0.055, threshold + 0.085, puddleField)
        * smoothstep(0.62, 0.94, wetness) * smoothstep(0.38, 0.80, soil) * saturate(coverage * 4.0);

    // Select broad wet patches, then shrink their outlines within the same world-space field.
    float lightRainSize = saturate(LightRainPuddleSize);
    float lightRainAmount = saturate(LightRainPuddleAmount);
    float patchThreshold = lerp(0.89, 0.22, lightRainAmount);
    float selectedPatches = smoothstep(patchThreshold - 0.09, patchThreshold + 0.07, broadPatches);
    float lightRainEdge = lerp(0.73, 0.35, lightRainSize);
    float shallowField = wetField + (saturate(DrySmoothness) - 0.25) * 0.12;
    float shallowWater = smoothstep(lightRainEdge - 0.05, lightRainEdge + 0.14, shallowField)
        * selectedPatches * smoothstep(0.24, 0.43, wetness) * smoothstep(0.35, 0.78, soil)
        * smoothstep(0.0, 0.12, lightRainAmount) * smoothstep(0.0, 0.12, lightRainSize);
    float shallowWaterWeight = 1.0 - smoothstep(0.48, 0.92, wetness);
    float shallowDarkening = shallowWater * shallowWaterWeight;
    // Saturated ground stays dark between puddles. Keep their mask for local contrast and gloss.
    float groundColorWetness = lerp(damp, wetness * soilMoisture, smoothstep(0.50, 0.95, wetness));
    float colorWetness = lerp(groundColorWetness, 1.0, max(puddle * 0.2, shallowDarkening * 0.7));
    float wetDarkening = saturate(Darkening);
    float exposedGround = (1.0 - saturate(max(puddle, shallowWater))) * lerp(1.0, 0.62, wetness);
    ApplyPlateauAshDeposit(DryColor, DrySmoothness, PositionWS.xz, GeometryNormalWS.y, soil,
        exposedGround, AshTint, AshCoverage, AshPatchSize, AshSeed, AshOpacity, AshPattern);
    Color = DryColor * (1.0 - colorWetness * wetDarkening) * (1.0 - puddle * wetDarkening * 0.85);

    // Soil darkens first. A reflective film forms in wetter patches as saturation rises.
    float filmStart = lerp(0.76, 0.49, wetField);
    float waterFilm = max(shallowWater, smoothstep(filmStart, filmStart + 0.14, wetness));
    float dampGloss = moistureRetention * lerp(wetness * 0.28, 1.0, waterFilm);
    float dampSheen = lerp(DrySmoothness, max(DrySmoothness, saturate(DampSmoothness)), dampGloss);
    Smoothness = lerp(dampSheen, max(dampSheen, saturate(WetSmoothness)), puddle);

    float dampWithoutFilm = smoothstep(0.0, 0.35, wetness) * (1.0 - waterFilm);
    float specularWetness = lerp(wetness, 1.0, waterFilm);
    float dampSpecular = lerp(1.0, 0.6, damp) * lerp(1.0, saturate(DampSpecularStrength), specularWetness);
    dampSpecular *= lerp(1.0, 0.6, dampWithoutFilm);
    dampSpecular *= lerp(1.0, 0.46, saturate(shallowWater * 2.5) * shallowWaterWeight);
    float reflectivity = 0.04 * lerp(dampSpecular, saturate(WetSpecularStrength), puddle);
    Specular = float3(reflectivity, reflectivity, reflectivity);

    float saturatedFilm = smoothstep(0.64, 0.90, dampGloss) * smoothstep(0.58, 0.91, wetness);
    float waterMask = max(max(puddle, shallowWater * shallowWaterWeight), saturatedFilm) * smoothstep(0.25, 0.72, soil);
    float rippleWater = smoothstep(0.12, 0.72, waterMask);
    float3 ripples = PlateauRainRipples(PositionWS.xz, rippleWater, RainRippleMinSize, RainRippleMaxSize,
        RainRippleDensity, RainRippleStrength, RainRippleField);
    RippleNormalWS = float3(ripples.x, 0.0, ripples.y) * 0.15;
    Color *= 1.0 + clamp(ripples.z, -0.75, 0.75) * 0.28;
}

#if defined(TWD_PLATEAU_DIRECT_LIGHTING)
float PlateauWetSpecularPeak(Light light, BRDFData brdf, half3 normalWS, half3 viewWS)
{
#if defined(_LIGHT_LAYERS)
    if (!IsMatchingLightLayer(light.layerMask, GetMeshRenderingLayer()))
        return 0.0;
#endif
    float radiance = max(light.color.r, max(light.color.g, light.color.b))
        * light.distanceAttenuation * light.shadowAttenuation * saturate(dot(normalWS, light.direction));
    return radiance * brdf.reflectivity * DirectBRDFSpecular(brdf, normalWS, light.direction, viewWS);
}

#if defined(_ADDITIONAL_LIGHTS)
float PlateauWetAdditionalPeak(uint lightIndex, float3 positionWS, BRDFData brdf, half3 normalWS,
    half3 viewWS, float knee)
{
    Light light = GetAdditionalLight(lightIndex, positionWS);
    float peak = PlateauWetSpecularPeak(light, brdf, normalWS, viewWS);
#if defined(_ADDITIONAL_LIGHT_SHADOWS) || defined(_LIGHT_COOKIES)
    [branch] if (peak > knee)
    {
        light = GetAdditionalLight(lightIndex, positionWS, half4(1, 1, 1, 1));
        peak = PlateauWetSpecularPeak(light, brdf, normalWS, viewWS);
    }
#endif
    return peak;
}
#endif
#endif

void PlateauWetHighlightLimit_float(float3 Specular, float Smoothness, float3 NormalWS, float3 PositionWS,
    float Limit, out float3 LimitedSpecular)
{
    LimitedSpecular = Specular;
#if defined(TWD_PLATEAU_DIRECT_LIGHTING)
    float wetness = saturate(_TwdPlateauWetness);
    [branch] if (wetness <= 0.0 || Limit <= 0.0)
        return;

    half3 normalWS = NormalizeNormalPerPixel((half3)NormalWS);
    half3 viewWS = GetWorldSpaceNormalizeViewDir(PositionWS);
    BRDFData brdf;
    half alpha = 1.0;
    half reflectivity = (half)Specular.r;
    InitializeBRDFDataDirect(half3(0, 0, 0), (half3)Specular, reflectivity,
        1.0 - reflectivity, (half)Smoothness, alpha, brdf);

    // Only compress the brightest lobe. Keep the weaker glints below the knee at their authored strength.
    float knee = Limit * 0.55;
    Light mainLight = GetMainLight();
    float peak = PlateauWetSpecularPeak(mainLight, brdf, normalWS, viewWS);
#if defined(MAIN_LIGHT_CALCULATE_SHADOWS) || defined(_LIGHT_COOKIES)
    [branch] if (peak > knee)
    {
        mainLight = GetMainLight(TransformWorldToShadowCoord(PositionWS), PositionWS, half4(1, 1, 1, 1));
        peak = PlateauWetSpecularPeak(mainLight, brdf, normalWS, viewWS);
    }
#endif

#if defined(_ADDITIONAL_LIGHTS)
#if USE_CLUSTER_LIGHT_LOOP
    InputData inputData = (InputData)0;
    inputData.positionWS = PositionWS;
    inputData.normalizedScreenSpaceUV = ComputeNormalizedDeviceCoordinates(PositionWS, GetWorldToHClipMatrix());
    TransformNormalizedScreenUV(inputData.normalizedScreenSpaceUV);
    [loop] for (uint lightIndex = 0; lightIndex < min(URP_FP_DIRECTIONAL_LIGHTS_COUNT, MAX_VISIBLE_LIGHTS); lightIndex++)
    {
        CLUSTER_LIGHT_LOOP_SUBTRACTIVE_LIGHT_CHECK
        peak = max(peak, PlateauWetAdditionalPeak(lightIndex, PositionWS, brdf, normalWS, viewWS, knee));
    }
#endif
    uint pixelLightCount = GetAdditionalLightsCount();
    LIGHT_LOOP_BEGIN(pixelLightCount)
        peak = max(peak, PlateauWetAdditionalPeak(lightIndex, PositionWS, brdf, normalWS, viewWS, knee));
    LIGHT_LOOP_END
#endif

    if (peak > knee)
    {
        float excess = peak - knee;
        float shoulder = Limit - knee;
        float compressed = knee + shoulder * excess / (shoulder + excess);
        LimitedSpecular *= lerp(1.0, compressed / peak, smoothstep(0.0, 0.35, wetness));
    }
#endif
}

#endif

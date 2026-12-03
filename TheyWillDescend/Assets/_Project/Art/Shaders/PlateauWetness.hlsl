#ifndef TWD_PLATEAU_WETNESS_INCLUDED
#define TWD_PLATEAU_WETNESS_INCLUDED

#if !defined(SHADERGRAPH_PREVIEW) && defined(SHADERPASS) && \
    (SHADERPASS == SHADERPASS_FORWARD || SHADERPASS == SHADERPASS_FORWARDONLY || SHADERPASS == SHADERPASS_GBUFFER)
#define TWD_PLATEAU_DIRECT_LIGHTING
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
#endif

float _TwdPlateauWetness;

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

void PlateauWetness_float(float3 DryColor, float DrySmoothness, float SoilMask, float3 PositionWS,
    float Darkening, float WetSmoothness, float WetSpecularStrength,
    float DampSmoothness, float WetPatchSize, float PuddleCoverage, float DampSpecularStrength,
    float LightRainPuddleSize, float LightRainPuddleAmount, float WetPatchSeed,
    out float3 Color, out float Smoothness, out float3 Specular)
{
    float wetness = saturate(_TwdPlateauWetness);
    float soil = saturate(SoilMask);
    float2 seedOffset = frac(round(WetPatchSeed) * float2(0.1031, 0.11369)) * 97.0;
    float2 patchPosition = PositionWS.xz / max(WetPatchSize, 0.1) + float2(14.2, 9.7) + seedOffset;
    float broadPatches = PlateauWetnessNoise(patchPosition);
    float finePatches = PlateauWetnessNoise(patchPosition * 3.4 + float2(3.2, 5.1));
    float wetField = lerp(broadPatches, finePatches, 0.24);

    float patch = smoothstep(0.26, 0.69, wetField);
    float moistureRetention = lerp(0.28, 1.0, soil) * lerp(0.20, 1.0, patch);
    float damp = wetness * moistureRetention;

    float coverage = saturate(PuddleCoverage);
    float threshold = lerp(0.92, 0.44, coverage);
    float puddleField = lerp(wetField, finePatches, 0.55);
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
    float colorWetness = lerp(damp, 1.0, max(puddle * 0.2, shallowDarkening * 0.7));
    Color = DryColor * (1.0 - colorWetness * saturate(Darkening));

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

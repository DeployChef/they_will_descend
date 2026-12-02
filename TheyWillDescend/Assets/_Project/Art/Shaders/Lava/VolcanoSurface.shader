Shader "TheyWillDescend/Environment/Volcano Surface"
{
    Properties
    {
        [Header(Basalt)]
        [MainTexture] _BaseMap("Basalt Base Color", 2D) = "white" {}
        [MainColor] _BaseColor("Basalt Tint", Color) = (1,1,1,1)
        [NoScaleOffset] [Normal] _BumpMap("Basalt Normal", 2D) = "bump" {}
        _BumpScale("Basalt Normal Strength", Range(0,2)) = 0.65
        _Smoothness("Basalt Smoothness", Range(0,1)) = 0.1
        _Metallic("Basalt Metallic", Range(0,1)) = 0

        [Header(Lava Flow)]
        [NoScaleOffset] _FlowAtlas("Channel UV and Coverage", 2D) = "black" {}
        [NoScaleOffset] _LavaColorMap("Lava Base Color", 2D) = "white" {}
        [NoScaleOffset] _LavaEmissionMap("Lava Emission", 2D) = "white" {}
        [NoScaleOffset] [Normal] _LavaNormalMap("Lava Normal", 2D) = "bump" {}
        _NormalStrength("Lava Normal Strength", Range(0,2)) = 0.65
        [HDR] _HeatColor("Heat Tint", Color) = (1,0.55,0.22,1)
        _EmissionStrength("Emission Strength", Range(0,8)) = 2.4
        _DownhillHeat("Heat At Foot", Range(0,1)) = 0.32
        _FlowSpeed("Flow Speed (tiles per second)", Range(0,1)) = 0.14
        _CrossTiles("Tiles Across", Range(0.2,4)) = 0.65
        _DownstreamTiles("Tiles Along", Range(1,30)) = 11

        [Header(Cooled Crust)]
        [NoScaleOffset] _CrustColorMap("Crust Base Color", 2D) = "white" {}
        [NoScaleOffset] _CrustMask("Crust Pattern (white is solid)", 2D) = "gray" {}
        _CrustTint("Crust Tint", Color) = (0.53,0.55,0.57,1)
        _CrustAmount("Floating Crust", Range(0,1)) = 0.50
        _CrustSpeed("Crust Speed (tiles per second)", Range(0,1)) = 0.075
        _BankWidth("Cooled Banks", Range(0.05,0.5)) = 0.26
        [HideInInspector] _Surface("__surface", Float) = 0
    }

    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" "Queue"="Geometry" }

        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/SurfaceInput.hlsl"

        TEXTURE2D(_FlowAtlas);       SAMPLER(sampler_FlowAtlas);
        TEXTURE2D(_LavaColorMap);    SAMPLER(sampler_LavaColorMap);
        TEXTURE2D(_LavaEmissionMap); SAMPLER(sampler_LavaEmissionMap);
        TEXTURE2D(_LavaNormalMap);   SAMPLER(sampler_LavaNormalMap);
        TEXTURE2D(_CrustColorMap);   SAMPLER(sampler_CrustColorMap);
        TEXTURE2D(_CrustMask);       SAMPLER(sampler_CrustMask);

        CBUFFER_START(UnityPerMaterial)
            float4 _BaseMap_ST;
            half4 _BaseColor;
            half4 _HeatColor;
            half4 _CrustTint;
            half _Surface;
            half _BumpScale;
            half _Smoothness;
            half _Metallic;
            half _NormalStrength;
            half _EmissionStrength;
            half _DownhillHeat;
            half _BankWidth;
            half _CrustAmount;
            float _CrossTiles;
            float _DownstreamTiles;
            float _FlowSpeed;
            float _CrustSpeed;
        CBUFFER_END

        void InitializeVolcanoSurface(float2 uv, out SurfaceData surface)
        {
            surface = (SurfaceData)0;
            surface.albedo = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, uv).rgb * _BaseColor.rgb;
            surface.normalTS = UnpackNormalScale(SAMPLE_TEXTURE2D(_BumpMap, sampler_BumpMap, uv), _BumpScale);
            surface.alpha = 1;
            surface.occlusion = 1;
            surface.metallic = _Metallic;
            surface.smoothness = _Smoothness;

            // The atlas stores flow coordinates multiplied by coverage for clean mip edges.
            float2 terrainUV = UNDO_TRANSFORM_TEX(uv, _BaseMap);
            float3 channel = SAMPLE_TEXTURE2D(_FlowAtlas, sampler_FlowAtlas, terrainUV).rgb;
            float2 flow = saturate(channel.rg / max(channel.b, 0.001));
            float2 tile = flow * float2(_CrossTiles, _DownstreamTiles);
            float2 liquidUV = tile + float2(0.045 * sin(tile.y * 1.9 - _Time.y * 0.8), -_Time.y * _FlowSpeed);
            float2 crustUV = tile * float2(1.55, 0.67) - float2(0, _Time.y * _CrustSpeed);
            float2 liquidDx = ddx(liquidUV);
            float2 liquidDy = ddy(liquidUV);
            float2 crustDx = ddx(crustUV);
            float2 crustDy = ddy(crustUV);

            UNITY_BRANCH
            if (channel.b > 0.007)
            {
                half offset = abs(2.0 * flow.x - 1.0);
                half pattern = SAMPLE_TEXTURE2D_GRAD(_CrustMask, sampler_CrustMask, crustUV, crustDx, crustDy).r;
                half bank = smoothstep(1.0 - _BankWidth * 1.55, 0.94, offset + (pattern - 0.5) * 0.14);
                half crustThreshold = lerp(0.88, 0.23, _CrustAmount);
                half plates = smoothstep(crustThreshold, crustThreshold + 0.24, pattern);
                half crust = max(bank, plates * 0.94);
                half3 molten = SAMPLE_TEXTURE2D_GRAD(_LavaColorMap, sampler_LavaColorMap, liquidUV, liquidDx, liquidDy).rgb;
                half3 hot = SAMPLE_TEXTURE2D_GRAD(_LavaEmissionMap, sampler_LavaEmissionMap, liquidUV, liquidDx, liquidDy).rgb;
                half3 clinker = SAMPLE_TEXTURE2D_GRAD(_CrustColorMap, sampler_CrustColorMap, crustUV, crustDx, crustDy).rgb;
                half hotCore = 1.0 - smoothstep(0.16, 0.90, offset);
                half vent = 1.0 - smoothstep(0.012, 0.067, flow.y);
                half temperature = lerp(1.0, _DownhillHeat, smoothstep(0.05, 0.98, flow.y));
                half3 innerHeat = half3(1.0, 0.19, 0.035) *
                                  hotCore * (0.10 * (0.7 + 0.3 * pattern) + 0.26 * vent);
                surface.emission = ((hot * 0.83 + molten * 0.26 + hotCore * 0.09) * (1.0 - crust)
                                    + innerHeat * (1.0 - bank)) * _HeatColor.rgb *
                                    (_EmissionStrength * temperature * channel.b);
                half clinkerValue = dot(clinker, half3(0.2126, 0.7152, 0.0722));
                half3 cooled = lerp(clinkerValue.xxx, clinker, 0.22) * _CrustTint.rgb;
                half3 lava = lerp(molten * 0.30, cooled, crust);
                half weight = channel.b * (1.0 - bank * 0.66);
                surface.albedo = lerp(surface.albedo, lava, weight);
                half3 liquidNormal = UnpackNormalScale(
                    SAMPLE_TEXTURE2D_GRAD(_LavaNormalMap, sampler_LavaNormalMap, liquidUV, liquidDx, liquidDy),
                    _NormalStrength * (1.0 - bank * 0.7));
                // Keep the basalt's tangent frame. Lava normals add fine detail to the shared surface.
                surface.normalTS = normalize(lerp(surface.normalTS, liquidNormal, weight * 0.65));
                surface.smoothness = lerp(surface.smoothness, lerp(0.23, 0.08, crust), weight);
            }
        }
        ENDHLSL

        Pass
        {
            Name "ForwardLit"
            Tags { "LightMode"="UniversalForwardOnly" }
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex LitPassVertex
            #pragma fragment LitPassFragment
            #pragma multi_compile_fog
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE _MAIN_LIGHT_SHADOWS_SCREEN
            #pragma multi_compile _ _ADDITIONAL_LIGHTS_VERTEX _ADDITIONAL_LIGHTS
            #pragma multi_compile _ _CLUSTER_LIGHT_LOOP
            #pragma multi_compile_fragment _ _ADDITIONAL_LIGHT_SHADOWS
            #pragma multi_compile_fragment _ _SHADOWS_SOFT
            #pragma multi_compile_fragment _ _SCREEN_SPACE_OCCLUSION
            #pragma multi_compile_instancing
            #define _NORMALMAP 1
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            #ifndef REQUIRES_WORLD_SPACE_POS_INTERPOLATOR
                #define REQUIRES_WORLD_SPACE_POS_INTERPOLATOR
            #endif
            #define InitializeStandardLitSurfaceData InitializeVolcanoSurface
            #include "Packages/com.unity.render-pipelines.universal/Shaders/LitForwardPass.hlsl"
            ENDHLSL
        }

        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode"="ShadowCaster" }
            ColorMask 0
            HLSLPROGRAM
            #pragma vertex ShadowPassVertex
            #pragma fragment ShadowPassFragment
            #pragma multi_compile_vertex _ _CASTING_PUNCTUAL_LIGHT_SHADOW
            #pragma multi_compile_instancing
            #include "Packages/com.unity.render-pipelines.universal/Shaders/ShadowCasterPass.hlsl"
            ENDHLSL
        }

        Pass
        {
            Name "DepthOnly"
            Tags { "LightMode"="DepthOnly" }
            ColorMask R
            HLSLPROGRAM
            #pragma vertex DepthOnlyVertex
            #pragma fragment DepthOnlyFragment
            #pragma multi_compile_instancing
            #include "Packages/com.unity.render-pipelines.universal/Shaders/DepthOnlyPass.hlsl"
            ENDHLSL
        }

        Pass
        {
            Name "DepthNormals"
            Tags { "LightMode"="DepthNormalsOnly" }
            HLSLPROGRAM
            #pragma vertex DepthNormalsVertex
            #pragma fragment DepthNormalsFragment
            #pragma multi_compile_fragment _ _GBUFFER_NORMALS_OCT
            #pragma multi_compile_instancing
            #include "Packages/com.unity.render-pipelines.universal/Shaders/DepthNormalsPass.hlsl"
            ENDHLSL
        }
    }
}

Shader "TheyWillDescend/Environment/Volcano Lava Stream"
{
    Properties
    {
        [Header(Molten Lava)]
        [NoScaleOffset] _LavaColorMap("Lava Base Color", 2D) = "white" {}
        [NoScaleOffset] _LavaEmissionMap("Lava Emission", 2D) = "white" {}
        [NoScaleOffset] [Normal] _LavaNormalMap("Lava Normal", 2D) = "bump" {}
        _NormalStrength("Normal Strength", Range(0,2)) = 0.65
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
    }

    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="TransparentCutout" "Queue"="AlphaTest" }
        Cull Back
        ZWrite On

        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
        #include "Packages/com.unity.render-pipelines.core/ShaderLibrary/Packing.hlsl"

        TEXTURE2D(_LavaColorMap);    SAMPLER(sampler_LavaColorMap);
        TEXTURE2D(_LavaEmissionMap); SAMPLER(sampler_LavaEmissionMap);
        TEXTURE2D(_LavaNormalMap);   SAMPLER(sampler_LavaNormalMap);
        TEXTURE2D(_CrustColorMap);   SAMPLER(sampler_CrustColorMap);
        TEXTURE2D(_CrustMask);       SAMPLER(sampler_CrustMask);

        CBUFFER_START(UnityPerMaterial)
            half4 _HeatColor;
            half4 _CrustTint;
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

        struct Attributes
        {
            float3 positionOS : POSITION;
            float3 normalOS : NORMAL;
            float4 tangentOS : TANGENT;
            float2 uv : TEXCOORD0;
            UNITY_VERTEX_INPUT_INSTANCE_ID
        };

        struct Varyings
        {
            float4 positionCS : SV_POSITION;
            float2 uv : TEXCOORD0;
            half3 normalWS : TEXCOORD1;
            half4 tangentWS : TEXCOORD2;
            float fogCoord : TEXCOORD3;
            UNITY_VERTEX_OUTPUT_STEREO
        };

        Varyings StreamVertex(Attributes input)
        {
            Varyings output = (Varyings)0;
            UNITY_SETUP_INSTANCE_ID(input);
            UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(output);
            output.positionCS = TransformObjectToHClip(input.positionOS);
            output.uv = input.uv;
            VertexNormalInputs frame = GetVertexNormalInputs(input.normalOS, input.tangentOS);
            output.normalWS = frame.normalWS;
            output.tangentWS = half4(frame.tangentWS, input.tangentOS.w * GetOddNegativeScale());
            output.fogCoord = ComputeFogFactor(output.positionCS.z);
            return output;
        }

        // The same fixed edge is used by color, depth priming and SSAO.
        float StreamOffset(float2 uv)
        {
            return abs(2.0 * uv.x - 1.0 + 0.065 * sin(uv.y * 93.0) +
                       0.032 * sin(uv.y * 217.0 + 0.8));
        }

        void ClipStream(float offset)
        {
            clip(0.975 - offset);
        }

        half4 StreamFragment(Varyings input) : SV_Target
        {
            UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(input);
            float offset = StreamOffset(input.uv);
            ClipStream(offset);

            float2 tile = input.uv * float2(_CrossTiles, _DownstreamTiles);
            float2 flowUV = tile + float2(0.045 * sin(tile.y * 1.9 - _Time.y * 0.8),
                                         -_Time.y * _FlowSpeed);
            float2 crustUV = tile * float2(1.55, 0.67) - float2(0, _Time.y * _CrustSpeed);
            half pattern = SAMPLE_TEXTURE2D(_CrustMask, sampler_CrustMask, crustUV).r;
            half bank = smoothstep(1.0 - _BankWidth * 1.55, 0.94, offset + (pattern - 0.5) * 0.17);
            half crustThreshold = lerp(0.88, 0.23, _CrustAmount);
            half plates = smoothstep(crustThreshold, crustThreshold + 0.24, pattern);
            half crust = max(bank, plates * 0.94);

            half3 molten = SAMPLE_TEXTURE2D(_LavaColorMap, sampler_LavaColorMap, flowUV).rgb;
            half3 hot = SAMPLE_TEXTURE2D(_LavaEmissionMap, sampler_LavaEmissionMap, flowUV).rgb;
            half3 clinker = SAMPLE_TEXTURE2D(_CrustColorMap, sampler_CrustColorMap, crustUV).rgb;
            half elevationHeat = lerp(1.0, _DownhillHeat, smoothstep(0.05, 0.98, input.uv.y));
            half core = 1.0 - smoothstep(0.16, 0.9, offset);
            half vent = 1.0 - smoothstep(0.012, 0.067, input.uv.y);
            half3 innerHeat = half3(1.0, 0.19, 0.035) *
                              (0.10 * core * (0.7 + 0.3 * pattern) + 0.26 * core * vent);
            half3 emission = ((hot * 0.83 + molten * 0.26 + core * 0.09) * (1.0 - crust)
                              + innerHeat * (1.0 - bank)) * _HeatColor.rgb *
                              (_EmissionStrength * elevationHeat);

            half3 normalTS = UnpackNormalScale(
                SAMPLE_TEXTURE2D(_LavaNormalMap, sampler_LavaNormalMap, flowUV),
                _NormalStrength * (1.0 - 0.7 * bank));
            half3 normalWS = normalize(input.normalWS);
            half3 tangentWS = normalize(input.tangentWS.xyz);
            half3 bitangentWS = cross(normalWS, tangentWS) * input.tangentWS.w;
            normalWS = normalize(TransformTangentToWorld(normalTS, half3x3(tangentWS, bitangentWS, normalWS)));
            Light sun = GetMainLight();
            half3 diffuse = max(SampleSH(normalWS), 0.0) + sun.color * saturate(dot(normalWS, sun.direction));
            half clinkerValue = dot(clinker, half3(0.2126, 0.7152, 0.0722));
            half3 cooled = lerp(clinkerValue.xxx, clinker, 0.28) * _CrustTint.rgb;
            half3 rock = lerp(molten * 0.30, cooled, crust);
            half3 color = rock * diffuse + emission;
            return half4(MixFog(color, input.fogCoord), 1.0);
        }

        half4 StreamDepth(Varyings input) : SV_Target
        {
            UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(input);
            ClipStream(StreamOffset(input.uv));
            return 0;
        }

        half4 StreamDepthNormals(Varyings input) : SV_Target
        {
            UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(input);
            ClipStream(StreamOffset(input.uv));
            float3 normalWS = normalize(input.normalWS);
            #if defined(_GBUFFER_NORMALS_OCT)
                float2 packedNormal = saturate(PackNormalOctQuadEncode(normalWS) * 0.5 + 0.5);
                return half4(PackFloat2To888(packedNormal), 0.0);
            #else
                return half4(normalWS, 0.0);
            #endif
        }
        ENDHLSL

        Pass
        {
            Name "StreamColor"
            Tags { "LightMode"="UniversalForwardOnly" }
            HLSLPROGRAM
            #pragma target 3.0
            #pragma vertex StreamVertex
            #pragma fragment StreamFragment
            #pragma multi_compile_fog
            ENDHLSL
        }

        Pass
        {
            Name "DepthOnly"
            Tags { "LightMode"="DepthOnly" }
            ColorMask R
            HLSLPROGRAM
            #pragma target 3.0
            #pragma vertex StreamVertex
            #pragma fragment StreamDepth
            ENDHLSL
        }

        Pass
        {
            Name "DepthNormals"
            Tags { "LightMode"="DepthNormalsOnly" }
            HLSLPROGRAM
            #pragma target 3.0
            #pragma vertex StreamVertex
            #pragma fragment StreamDepthNormals
            #pragma multi_compile_fragment _ _GBUFFER_NORMALS_OCT
            ENDHLSL
        }
    }
}

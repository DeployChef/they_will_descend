// Blends the day and night skies, then blends in the ashfall cubemap.
// TimeLightController drives the time-of-day and weather weights independently.
Shader "Custom/Skybox/CubemapBlend"
{
    Properties
    {
        _Tex1 ("Cubemap Day", Cube) = "grey" {}
        _Tex2 ("Cubemap Night", Cube) = "black" {}
        _Exposure1 ("Exposure Day", Range(0, 8)) = 1.0
        _Exposure2 ("Exposure Night", Range(0, 8)) = 1.0
        _Blend ("Blend (0=Night, 1=Day)", Range(0, 1)) = 0
        [Gamma] _TintColor ("Tint Color", Color) = (0.5, 0.5, 0.5, 1)
        _AshfallTex ("Ashfall Cubemap", Cube) = "black" {}
        _AshfallExposure ("Ashfall Exposure", Range(0, 8)) = 1
        [Gamma] _AshfallTint ("Ashfall Tint", Color) = (0.5, 0.5, 0.5, 1)
        _AshfallBlend ("Ashfall Blend", Range(0, 1)) = 0
    }
    SubShader
    {
        Tags { "Queue" = "Background" "RenderType" = "Background" "PreviewType" = "Skybox" }
        Cull Off ZWrite Off

        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"

            UNITY_DECLARE_TEXCUBE(_Tex1);
            UNITY_DECLARE_TEXCUBE(_Tex2);
            half4 _Tex1_HDR;
            half4 _Tex2_HDR;
            float4 _TintColor;
            half _Exposure1;
            half _Exposure2;
            half _Blend;

            UNITY_DECLARE_TEXCUBE(_AshfallTex);
            half4 _AshfallTex_HDR;
            half4 _AshfallTint;
            half _AshfallExposure;
            half _AshfallBlend;

            struct appdata
            {
                float4 vertex : POSITION;
            };

            struct v2f
            {
                float4 vertex : SV_POSITION;
                float3 texcoord : TEXCOORD0;
            };

            v2f vert (appdata v)
            {
                v2f o;
                o.vertex = UnityObjectToClipPos(v.vertex);
                o.texcoord = v.vertex.xyz;
                return o;
            }

            half4 frag (v2f i) : SV_Target
            {
                half3 sky = 0;
                UNITY_BRANCH
                if (_AshfallBlend < 1)
                {
                    half3 day = DecodeHDR(UNITY_SAMPLE_TEXCUBE(_Tex1, i.texcoord), _Tex1_HDR) * _Exposure1;
                    half3 night = DecodeHDR(UNITY_SAMPLE_TEXCUBE(_Tex2, i.texcoord), _Tex2_HDR) * _Exposure2;
                    sky = lerp(night, day, _Blend) * _TintColor.rgb;
                }

                UNITY_BRANCH
                if (_AshfallBlend > 0)
                {
                    half3 ashfall = DecodeHDR(UNITY_SAMPLE_TEXCUBE(_AshfallTex, i.texcoord), _AshfallTex_HDR);
                    ashfall *= _AshfallTint.rgb * _AshfallExposure;
                    sky = lerp(sky, ashfall, _AshfallBlend);
                }

                return half4(sky * unity_ColorSpaceDouble.rgb, 1);
            }
            ENDCG
        }
    }
    Fallback Off
}

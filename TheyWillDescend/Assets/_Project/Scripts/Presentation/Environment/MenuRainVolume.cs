using TheyWillDescend.Presentation.Cameras;
using UnityEngine;
using UnityEngine.VFX;

namespace TheyWillDescend.Presentation.Environment
{
    [DefaultExecutionOrder(200)]
    [DisallowMultipleComponent]
    [RequireComponent(typeof(VisualEffect))]
    public sealed class MenuRainVolume : MonoBehaviour
    {
        private static readonly int RainRate = Shader.PropertyToID("RainRate");

        [SerializeField, Min(1f)] private float distanceFromCamera = 25f;
        [SerializeField, Min(0f)] private float menuSpawnRate = 550f;
        [SerializeField, Min(1f)] private float referenceWorldRainRate = 5000f;

        private VisualEffect foregroundRain;
        private VisualEffect worldRain;
        private Camera outputCamera;

        private void Awake()
        {
            foregroundRain = GetComponent<VisualEffect>();
            worldRain = transform.parent != null ? transform.parent.GetComponent<VisualEffect>() : null;
            foregroundRain.SetFloat(RainRate, 0f);
        }

        private void LateUpdate()
        {
            var cameraSwitch = PauseCameraSwitch.Current;
            float menuBlend = cameraSwitch != null ? cameraSwitch.MenuBlendProgress : 0f;
            if (menuBlend <= 0f || worldRain == null || !worldRain.isActiveAndEnabled)
            {
                foregroundRain.SetFloat(RainRate, 0f);
                return;
            }

            if (outputCamera == null)
                outputCamera = Camera.main;

            if (outputCamera == null)
            {
                foregroundRain.SetFloat(RainRate, 0f);
                return;
            }

            var cameraTransform = outputCamera.transform;
            transform.SetPositionAndRotation(
                cameraTransform.position + cameraTransform.forward * distanceFromCamera,
                cameraTransform.rotation);

            float worldIntensity = Mathf.Max(0f, worldRain.GetFloat(RainRate)) / referenceWorldRainRate;
            float foregroundWeight = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.15f, 0.85f, menuBlend));
            foregroundRain.SetFloat(RainRate, menuSpawnRate * worldIntensity * foregroundWeight);
        }

        private void OnDisable()
        {
            if (foregroundRain != null)
                foregroundRain.SetFloat(RainRate, 0f);
        }
    }
}

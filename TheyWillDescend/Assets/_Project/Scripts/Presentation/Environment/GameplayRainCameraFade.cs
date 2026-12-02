using TheyWillDescend.Presentation.Cameras;
using UnityEngine;
using UnityEngine.VFX;

namespace TheyWillDescend.Presentation.Environment
{
    [DisallowMultipleComponent]
    [RequireComponent(typeof(VisualEffect))]
    public sealed class GameplayRainCameraFade : MonoBehaviour
    {
        private static readonly int VisibleDistanceId = Shader.PropertyToID("VisibleDistance");

        [SerializeField] private RTSCameraController gameplayCamera;
        [SerializeField] private FadeDistances lightRain = new(10f, 40f, 60f, 80f);
        [SerializeField] private FadeDistances heavyRain = new(40f, 60f, 80f, 120f);

        private VisualEffect _rain;
        private float _authoredDistance;
        private float _lastDistance;
        private float _heavyRainBlend;
        private bool _hasDistance;

        [System.Serializable]
        private struct FadeDistances
        {
            [Min(0f)] public float ClosestDistance;
            [Min(0f)] public float SecondDistance;
            [Min(0f)] public float ThirdDistance;
            [Min(0f)] public float FarthestDistance;

            public FadeDistances(float closest, float second, float third, float farthest)
            {
                ClosestDistance = closest;
                SecondDistance = second;
                ThirdDistance = third;
                FarthestDistance = farthest;
            }

            public float AtStep(float step)
            {
                if (step < 1f)
                    return Mathf.Lerp(ClosestDistance, SecondDistance, step);
                if (step < 2f)
                    return Mathf.Lerp(SecondDistance, ThirdDistance, step - 1f);
                return Mathf.Lerp(ThirdDistance, FarthestDistance, step - 2f);
            }
        }

        private void Awake()
        {
            _rain = GetComponent<VisualEffect>();
            _hasDistance = _rain.HasFloat(VisibleDistanceId);
            if (_hasDistance)
            {
                _authoredDistance = _rain.GetFloat(VisibleDistanceId);
                _lastDistance = _authoredDistance;
            }
        }

        public void SetHeavyRainBlend(float blend) => _heavyRainBlend = Mathf.Clamp01(blend);

        private void LateUpdate()
        {
            if (!_hasDistance || gameplayCamera == null)
                return;

            float gameplayDistance = DistanceAtZoom(gameplayCamera.NormalizedZoom);
            var cameraSwitch = PauseCameraSwitch.Current;
            float menuBlend = cameraSwitch != null ? cameraSwitch.MenuBlendProgress : 0f;
            float distance = Mathf.Lerp(gameplayDistance, _authoredDistance, menuBlend);
            if (distance == _lastDistance)
                return;

            _rain.SetFloat(VisibleDistanceId, distance);
            _lastDistance = distance;
        }

        private float DistanceAtZoom(float zoom)
        {
            float step = zoom * 3f;
            float nearestStep = Mathf.Round(step);
            if (Mathf.Abs(step - nearestStep) < 0.0001f)
                step = nearestStep;

            return Mathf.Lerp(lightRain.AtStep(step), heavyRain.AtStep(step), _heavyRainBlend);
        }

        private void OnDisable()
        {
            if (!_hasDistance || _rain == null)
                return;

            _rain.SetFloat(VisibleDistanceId, _authoredDistance);
            _lastDistance = _authoredDistance;
        }
    }
}

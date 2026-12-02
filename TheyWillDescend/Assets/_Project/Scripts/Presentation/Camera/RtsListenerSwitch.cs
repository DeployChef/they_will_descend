using FMODUnity;
using TheyWillDescend.Presentation.Infrastructure;
using UnityEngine;

namespace TheyWillDescend.Presentation.Cameras
{
    /// <summary>
    /// Переключение FMOD-слушателя для свободной RTS-камеры (схема «листенер на камере + тень»):
    /// камера высоко (дальше SwitchHeight от земли) — уши на камере, правильная перспектива обзора с высоты;
    /// камера низко (изометрия/близко к земле) — уши в «тени»: точка фокуса (центр экрана) на земле.
    /// Переключение с гистерезисом, чтобы режим не дребезжал на пороге.
    ///
    /// Атрибуты listener 0 пишет каждый LateUpdate (перекрывая Update штатного StudioListener
    /// на этой же камере — он остаётся включённым ради регистрации слушателя). MusicDirector.
    /// FollowListener читает listener 0 — музыка переезжает со слушателем сама.
    /// Оверлей (OnGUI): правый верхний угол — текущий слушатель; маркер — точка фокуса на экране.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class RtsListenerSwitch : MonoBehaviour
    {
        public enum ListenerMode { Camera, Shadow }

        [Header("Switch (высота камеры над землёй)")]
        [Tooltip("Высота камеры над землёй, НИЖЕ которой слушатель — тень (точка перехода вниз). Обратно на камеру — выше SwitchHeight + Hysteresis.")]
        [SerializeField] float switchHeight = 12f;

        [Tooltip("Гистерезис только на возврат (м): тень держится, пока камера не поднимется выше SwitchHeight + Hysteresis. Против дребезга на пороге.")]
        [SerializeField] float hysteresis = 1f;

        [Header("Debug")]
        [Tooltip("Оверлей Game View: правый верх — кто слушатель, маркер — фокус на экране.")]
        [SerializeField] bool showOverlay = true;

        [Tooltip("Подписи и линии в Scene View (играет только в Play Mode).")]
        [SerializeField] bool showSceneGizmos = true;

        [Tooltip("Писать в консоль каждое переключение слушателя (камера↔тень).")]
        [SerializeField] bool logSwitches = true;

        static readonly Plane GroundPlane = new Plane(Vector3.up, 0f);

        Camera _camera;
        ListenerMode _mode = ListenerMode.Camera;
        Vector3 _listenerPosition;
        Vector3 _listenerVelocity;
        Vector3 _shadowPoint;
        bool _shadowValid;
        float _height;
        float _lastTime = -1f;

        /// <summary>Текущий слушатель (камера или тень).</summary>
        public ListenerMode Mode => _mode;

        void Awake()
        {
            _camera = GetComponent<Camera>();
            if (_camera == null)
                _camera = Camera.main;

            // Плагиновый StudioListener НЕ выключаем: он держит регистрацию слушателя
            // (иначе FMOD варнит «add a Studio Listener»). Он пишет атрибуты в Update,
            // мы перекрываем их в LateUpdate — наш вызов всегда последний в кадре.
        }

        void LateUpdate()
        {
            if (_camera == null || !RuntimeManager.IsInitialized)
                return;

            var camPos = _camera.transform.position;
            var now = Time.time;
            var dt = _lastTime > 0f ? now - _lastTime : 0f;
            _lastTime = now;

            // Земля — плоскость y=0 (город стоит на нуле, как и WindAmbience считает высоту).
            _height = camPos.y;

            // Режим: ниже switchHeight — тень (порог ровно 12 от земли); обратно на
            // камеру — выше switchHeight + hysteresis. Гистерезис только на возврат,
            // чтобы режим не дребезжал, когда камера висит у порога.
            if (_mode == ListenerMode.Camera)
            {
                if (_height < switchHeight)
                    SwitchTo(ListenerMode.Shadow);
            }
            else if (_height > switchHeight + Mathf.Max(0f, hysteresis))
            {
                SwitchTo(ListenerMode.Camera);
            }

            _shadowValid = ComputeShadowPoint(camPos, out _shadowPoint);
            var useShadow = _mode == ListenerMode.Shadow && _shadowValid;
            var target = useShadow ? _shadowPoint : camPos;

            // Скорость слушателя — для доплера: дельта позиции между кадрами.
            _listenerVelocity = dt > 0f ? (target - _listenerPosition) / dt : Vector3.zero;
            _listenerPosition = target;

            // Базис ушей обязан быть ортонормальным (иначе FMOD варнит CHECKATTRIBUTES):
            // тень — горизонтальный forward + мировой up; камера — родные оси камеры
            // (они ортонормальны по определению transform).
            var forward = _camera.transform.forward;
            var up = Vector3.up;
            if (useShadow)
            {
                forward.y = 0f;
                if (forward.sqrMagnitude < 1e-6f)
                    forward = Vector3.forward;
                forward.Normalize();
            }
            else
            {
                up = _camera.transform.up;
            }

            var attributes = new FMOD.ATTRIBUTES_3D
            {
                position = ToFmod(_listenerPosition),
                velocity = ToFmod(_listenerVelocity),
                forward = ToFmod(forward),
                up = ToFmod(up),
            };

            RuntimeManager.StudioSystem.setListenerAttributes(0, attributes);

            // Телеметрия раз в секунду: видно режим и высоту, даже пока ничего не переключается.
            if (logSwitches && Time.frameCount % 60 == 0)
                GameLog.Info($"RtsListenerSwitch: mode={_mode} h={_height:F1}м (порог {switchHeight:F1}).");
        }

        /// <summary>
        /// Точка фокуса на земле: луч из центра экрана (Viewport 0.5/0.5) до плоскости y=0.
        /// Камера смотрит выше горизонта — тень встаёт под камерой.
        /// </summary>
        bool ComputeShadowPoint(Vector3 camPos, out Vector3 point)
        {
            var ray = _camera.ViewportPointToRay(new Vector3(0.5f, 0.5f, 0f));
            if (GroundPlane.Raycast(ray, out var enter) && enter > 0f)
            {
                point = ray.GetPoint(enter);
                return true;
            }

            point = new Vector3(camPos.x, 0f, camPos.z);
            return true;
        }

        static FMOD.VECTOR ToFmod(Vector3 v) => new FMOD.VECTOR { x = v.x, y = v.y, z = v.z };

        void SwitchTo(ListenerMode mode)
        {
            _mode = mode;
            if (logSwitches)
                GameLog.Info($"RtsListenerSwitch: слушатель = {mode} (h={_height:F1}м, порог {switchHeight:F1}м).");
        }

        // ===== Debug: оверлей Game View и гизмо Scene View =====

        void OnGUI()
        {
            if (!showOverlay)
                return;

            // Правый верхний угол: кто сейчас слушатель.
            var modeText = _mode == ListenerMode.Shadow ? "SHADOW (фокус на земле)" : "CAMERA";
            var text = $"LISTENER: {modeText}   h={_height:F1}m / switch {switchHeight:F1}m";
            var box = new Rect(Screen.width - 470, 10, 460, 24);
            var prev = GUI.color;
            GUI.color = _mode == ListenerMode.Shadow ? new Color(0.4f, 1f, 0.6f) : new Color(0.55f, 0.75f, 1f);
            GUI.Box(box, GUIContent.none);
            GUI.color = prev;
            GUI.Label(box, text);

            // Маркер фокуса на экране: точка тени, спроецированная в пиксели.
            if (!_shadowValid || _camera == null)
                return;

            var screen = _camera.WorldToScreenPoint(_shadowPoint);
            if (screen.z <= 0f)
                return;

            var px = screen.x;
            var py = Screen.height - screen.y; // GUI: y сверху вниз.
            DrawCross(new Vector2(px, py), 9f);

            var focusLabel = new Rect(px + 12f, py - 10f, 140f, 20f);
            GUI.Label(focusLabel, _mode == ListenerMode.Shadow ? "FOCUS = ears" : "focus");
        }

        static void DrawCross(Vector2 c, float r)
        {
            DrawRect(new Rect(c.x - r, c.y - 1f, r * 2f, 2f)); // горизонтальная
            DrawRect(new Rect(c.x - 1f, c.y - r, 2f, r * 2f)); // вертикальная
        }

        static void DrawRect(Rect rect)
        {
            var prev = GUI.color;
            GUI.color = new Color(1f, 0.85f, 0.2f, 0.9f);
            GUI.DrawTexture(rect, Texture2D.whiteTexture);
            GUI.color = prev;
        }

        void OnDrawGizmosSelected()
        {
            if (!showSceneGizmos || !Application.isPlaying)
                return;

            var cam = _camera != null ? _camera : Camera.main;
            if (cam == null)
                return;

            var camPos = cam.transform.position;

            Gizmos.color = _mode == ListenerMode.Shadow ? new Color(0.4f, 1f, 0.6f) : new Color(0.55f, 0.75f, 1f);
            Gizmos.DrawSphere(_listenerPosition, _mode == ListenerMode.Shadow ? 0.5f : 0.8f);
            Gizmos.color = new Color(1f, 0.85f, 0.2f, 0.8f);
            Gizmos.DrawWireSphere(_shadowPoint, 0.35f);
            Gizmos.DrawLine(camPos, _shadowPoint);

#if UNITY_EDITOR
            UnityEditor.Handles.Label(
                _listenerPosition + Vector3.up * 1.2f,
                $"Listener: {_mode} (h={_height:F1}m)\nshadow/focus: {_shadowPoint}");
#endif
        }
    }
}

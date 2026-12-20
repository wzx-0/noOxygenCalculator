using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using System.Reflection.Emit;
using HarmonyLib;
using Klei.AI;
using KSerialization;
using STRINGS;
using UnityEngine;

namespace OniPersonalQoLPack.Modules.SuppressNotifications
{
    /// <summary>
    /// 屏蔽建筑/实体警告通知（替代 Suppress Notifications 1832319118）：
    /// 1. 保留原 SuppressNotifications 命名空间下的序列化组件，确保旧存档已屏蔽状态 100% 零丢失；
    /// 2. 全面汉化“屏蔽当前 / 清除屏蔽 / 受损血条 / 状态项 / 通知”按钮与提示文本。
    /// </summary>
    internal static class SuppressNotificationsModule
    {
        public static void Register(Harmony harmony)
        {
            ModEntry.PatchClasses(harmony,
                typeof(global::SuppressNotifications.ApplySuppressionToPrefabs_Patch),
                typeof(global::SuppressNotifications.NotificationInterceptor_Patch),
                typeof(global::SuppressNotifications.StatusItemGroup_AddStatusItem_Patch),
                typeof(global::SuppressNotifications.Notifier_Add_Patch),
                typeof(global::SuppressNotifications.Notifier_Remove_Patch),
                typeof(global::SuppressNotifications.RegisterCopyEntitySettingsTool_Patch),
                typeof(global::SuppressNotifications.TriggerAmountCopy_Patch),
                typeof(global::SuppressNotifications.MaintainDamageBarSuppression_Patch));
        }
    }
}

namespace SuppressNotifications
{
    internal static class SuppressStrings
    {
        public const string SuppressButtonName = "屏蔽当前提醒";
        public static readonly string SuppressButtonTooltip = UI.FormatAsKeyWord("屏蔽") + "以下状态图标与通知：";
        public const string ClearButtonName = "清除已屏蔽";
        public static readonly string ClearButtonTooltip = UI.FormatAsKeyWord("恢复显示") + "以下已屏蔽项：";
        public const string DamageBarLabel = "受损血条";
        public const string StatusLabel = "<b>状态图标：</b>";
        public const string NotificationLabel = "<b>通知提醒：</b>";
    }

    internal static class SuppressExtensions
    {
        public static NotificationsSuppressedComp GetSuppressedComp(this Notification notification)
        {
            if (notification == null || notification.Notifier == null)
                return null;
            return notification.Notifier.gameObject.GetComponent<NotificationsSuppressedComp>();
        }

        public static void SetDamageBarHidden(this ProgressBar pb, bool shouldHide)
        {
            if (pb == null)
                return;
            var cg = pb.GetComponent<CanvasGroup>();
            if (cg != null)
                cg.alpha = shouldHide ? 0f : 1f;
        }
    }

    [HarmonyPatch(typeof(Assets), "CreatePrefabs")]
    internal static class ApplySuppressionToPrefabs_Patch
    {
        private static void Postfix()
        {
            if (Assets.Prefabs == null)
                return;

            foreach (var prefab in Assets.Prefabs)
            {
                if (prefab == null)
                    continue;
                var go = prefab.gameObject;
                if (go == null)
                    continue;

                if (go.GetComponent<Uprootable>() != null ||
                    go.GetComponent<MinionBrain>() != null ||
                    go.GetComponent<Geyser>() != null)
                {
                    go.AddOrGet<EntitySuppressionButton>();
                }
                else if (go.GetComponent<Capturable>() != null)
                {
                    go.AddOrGet<CritterSuppressionButton>();
                }
                else if (go.GetComponent<BuildingComplete>() != null)
                {
                    go.AddOrGet<BuildingSuppressionButton>();
                }
            }
        }
    }

    [HarmonyPatch(typeof(NotificationScreen), nameof(NotificationScreen.AddNotification))]
    internal static class NotificationInterceptor_Patch
    {
        private static bool Prefix(Notification notification)
        {
            return notification.GetSuppressedComp()?.ShouldNotify(notification) ?? true;
        }
    }

    [HarmonyPatch(typeof(StatusItemGroup), "AddStatusItem")]
    internal static class StatusItemGroup_AddStatusItem_Patch
    {
        private static IEnumerable<CodeInstruction> Transpiler(IEnumerable<CodeInstruction> instructions)
        {
            var shouldShow = AccessTools.Method(typeof(StatusItem), nameof(StatusItem.ShouldShowIcon));
            var getGo = AccessTools.Method(typeof(StatusItemGroup), "get_gameObject");
            var sub = AccessTools.Method(typeof(StatusItemGroup_AddStatusItem_Patch), nameof(ShouldShowIconSub));

            foreach (var instr in instructions)
            {
                if (instr.Is(OpCodes.Callvirt, shouldShow))
                {
                    yield return new CodeInstruction(OpCodes.Ldarg_0);
                    yield return new CodeInstruction(OpCodes.Call, getGo);
                    yield return new CodeInstruction(OpCodes.Call, sub);
                }
                else
                {
                    yield return instr;
                }
            }
        }

        private static bool ShouldShowIconSub(StatusItem statusItem, GameObject gameObject)
        {
            if (gameObject != null)
            {
                var comp = gameObject.GetComponent<StatusItemsSuppressedComp>();
                if (comp != null)
                    return comp.ShouldShowIcon(statusItem);
            }
            return statusItem.ShouldShowIcon();
        }
    }

    [HarmonyPatch(typeof(Notifier), nameof(Notifier.Add))]
    internal static class Notifier_Add_Patch
    {
        private static void Postfix(Notification notification)
        {
            notification.GetSuppressedComp()?.notifications?.Add(notification);
        }
    }

    [HarmonyPatch(typeof(Notifier), nameof(Notifier.Remove))]
    internal static class Notifier_Remove_Patch
    {
        private static void Prefix(Notification notification)
        {
            notification.GetSuppressedComp()?.notifications?.Remove(notification);
        }
    }

    [HarmonyPatch(typeof(PlayerController), "OnPrefabInit")]
    internal static class RegisterCopyEntitySettingsTool_Patch
    {
        private static void Postfix(PlayerController __instance)
        {
            if (__instance == null)
                return;

            var tools = new List<InterfaceTool>(__instance.tools);
            var go = new GameObject(typeof(CopyEntitySettingsTool).Name);
            go.AddComponent<CopyEntitySettingsTool>();
            go.transform.SetParent(__instance.gameObject.transform);
            go.SetActive(true);
            go.SetActive(false);
            tools.Add(go.GetComponent<InterfaceTool>());
            __instance.tools = tools.ToArray();
        }
    }

    [HarmonyPatch(typeof(Amount), nameof(Amount.Copy))]
    internal static class TriggerAmountCopy_Patch
    {
        private static void Postfix(GameObject to, GameObject from)
        {
            if (to != null && from != null)
                to.Trigger((int)GameHashes.CopySettings, from);
        }
    }

    [HarmonyPatch(typeof(BuildingHP.SMInstance), "CreateProgressBar")]
    internal static class MaintainDamageBarSuppression_Patch
    {
        private static void Postfix(BuildingHP.SMInstance __instance, ref ProgressBar ___progressBar)
        {
            if (___progressBar == null || __instance == null)
                return;

            var comp = __instance.GetComponent<BuildingHealthSuppressedComp>();
            if (comp != null)
                ___progressBar.SetDamageBarHidden(comp.HideDmgBar);
        }
    }

    [SerializationConfig(MemberSerialization.OptIn)]
    public class BuildingHealthSuppressedComp : KMonoBehaviour, ISaveLoadable
    {
        [Serialize]
        private bool _hideDMGBar;

        private BuildingHP.SMInstance smi;

        public bool HideDmgBar => _hideDMGBar;

        private static readonly AccessTools.FieldRef<BuildingHP.SMInstance, ProgressBar> ProgressBarRef =
            AccessTools.FieldRefAccess<BuildingHP.SMInstance, ProgressBar>("progressBar");

        private ProgressBar ProgressBar
        {
            get
            {
                if (smi == null)
                {
                    var hp = gameObject.GetComponent<BuildingHP>();
                    if (hp != null)
                        smi = hp.GetSMI<BuildingHP.SMInstance>();
                }
                return smi != null ? ProgressBarRef(smi) : null;
            }
        }

        protected override void OnPrefabInit()
        {
            Subscribe((int)GameHashes.CopySettings, OnCopySettings);
        }

        public void SetDamageBar(bool shouldHide)
        {
            _hideDMGBar = shouldHide;
            if (ProgressBar != null)
                ProgressBar.SetDamageBarHidden(shouldHide);
        }

        private void OnCopySettings(object data)
        {
            var srcGo = data as GameObject;
            var comp = srcGo != null ? srcGo.GetComponent<BuildingHealthSuppressedComp>() : null;
            if (comp != null)
                SetDamageBar(comp.HideDmgBar);
        }
    }

    [SerializationConfig(MemberSerialization.OptIn)]
    public class NotificationsSuppressedComp : KMonoBehaviour, ISaveLoadable
    {
        [Serialize]
        public List<string> suppressedNotifications;

        public List<Notification> notifications;

        protected override void OnPrefabInit()
        {
            Init();
            Subscribe((int)GameHashes.CopySettings, OnCopySettings);
        }

        internal void Init()
        {
            if (notifications == null)
                notifications = new List<Notification>();
            if (suppressedNotifications == null)
                suppressedNotifications = new List<string>();
        }

        public bool ShouldNotify(Notification notification)
        {
            if (notification == null || suppressedNotifications == null)
                return true;
            return !suppressedNotifications.Contains(notification.titleText);
        }

        public List<Notification> GetSuppressableNotifications()
        {
            var list = new List<Notification>();
            if (notifications == null)
                return list;
            foreach (var n in notifications)
            {
                if (ShouldNotify(n))
                    list.Add(n);
            }
            return list;
        }

        public void SuppressNotifications()
        {
            foreach (var n in GetSuppressableNotifications())
            {
                if (!suppressedNotifications.Contains(n.titleText))
                    suppressedNotifications.Add(n.titleText);
            }
            RefreshNotifications();
        }

        public void UnsupressNotifications()
        {
            suppressedNotifications.Clear();
            RefreshNotifications();
        }

        private void RefreshNotifications()
        {
            if (notifications == null)
                return;
            foreach (var item in notifications.ToList())
            {
                var notifier = item.Notifier;
                if (notifier == null)
                    continue;
                item.Clear();
                notifier.Add(item);
            }
        }

        internal void OnCopySettings(object data)
        {
            var srcGo = data as GameObject;
            var comp = srcGo != null ? srcGo.GetComponent<NotificationsSuppressedComp>() : null;
            if (comp != null && comp.suppressedNotifications != null)
            {
                suppressedNotifications = new List<string>(comp.suppressedNotifications);
                RefreshNotifications();
            }
        }
    }

    [SerializationConfig(MemberSerialization.OptIn)]
    public class StatusItemsSuppressedComp : KMonoBehaviour, ISaveLoadable
    {
        [Serialize]
        public List<string> suppressedStatusItemTitles;

        private StatusItemGroup statusItemGroup;

        protected override void OnPrefabInit()
        {
            Init();
            Subscribe((int)GameHashes.CopySettings, OnCopySettings);
        }

        internal void Init()
        {
            if (suppressedStatusItemTitles == null)
                suppressedStatusItemTitles = new List<string>();
            if (statusItemGroup == null)
            {
                var sel = gameObject.GetComponent<KSelectable>();
                if (sel != null)
                    statusItemGroup = sel.GetStatusItemGroup();
            }
        }

        public void SuppressStatusItems()
        {
            var suppressable = GetSuppressableStatusItems();
            var suppressed = GetSuppressedStatusItems();
            foreach (var item in suppressable)
            {
                if (!suppressedStatusItemTitles.Contains(item.Name))
                    suppressedStatusItemTitles.Add(item.Name);
            }
            RefreshStatusItems(suppressable, suppressed);
        }

        public void UnsuppressStatusItems()
        {
            var suppressable = GetSuppressableStatusItems();
            var suppressed = GetSuppressedStatusItems();
            suppressedStatusItemTitles.Clear();
            RefreshStatusItems(suppressable, suppressed);
        }

        private void RefreshStatusItems(List<StatusItem> wasActive, List<StatusItem> wasSuppressed)
        {
            if (statusItemGroup == null || statusItemGroup.gameObject == null || Game.Instance == null)
                return;

            var tr = statusItemGroup.gameObject.transform;
            foreach (var item in wasActive)
            {
                if (!ShouldShowIcon(item))
                    Game.Instance.RemoveStatusItem(tr, item);
            }
            foreach (var item in wasSuppressed)
            {
                if (ShouldShowIcon(item))
                    Game.Instance.AddStatusItem(tr, item);
            }
        }

        public List<StatusItem> GetSuppressedStatusItems()
        {
            var list = new List<StatusItem>();
            foreach (var item in GetCurrentStatusItems())
            {
                if (!ShouldShowIcon(item) && item.ShouldShowIcon())
                    list.Add(item);
            }
            return list;
        }

        public List<StatusItem> GetSuppressableStatusItems()
        {
            var list = new List<StatusItem>();
            foreach (var item in GetCurrentStatusItems())
            {
                if (ShouldShowIcon(item))
                    list.Add(item);
            }
            return list;
        }

        private List<StatusItem> GetCurrentStatusItems()
        {
            var list = new List<StatusItem>();
            if (statusItemGroup == null)
                return list;

            using (var enumerator = statusItemGroup.GetEnumerator())
            {
                while (enumerator.MoveNext())
                    list.Add(enumerator.Current.item);
            }
            return list;
        }

        public bool ShouldShowIcon(StatusItem statusItem)
        {
            if (statusItem == null || !statusItem.ShouldShowIcon())
                return false;
            return suppressedStatusItemTitles == null || !suppressedStatusItemTitles.Contains(statusItem.Name);
        }

        internal void OnCopySettings(object data)
        {
            var srcGo = data as GameObject;
            var comp = srcGo != null ? srcGo.GetComponent<StatusItemsSuppressedComp>() : null;
            if (comp != null && comp.suppressedStatusItemTitles != null)
            {
                var active = GetSuppressableStatusItems();
                var suppressed = GetSuppressedStatusItems();
                suppressedStatusItemTitles = new List<string>(comp.suppressedStatusItemTitles);
                RefreshStatusItems(active, suppressed);
            }
        }
    }

    public class SuppressionButton : KMonoBehaviour
    {
        [MyCmpAdd]
        private StatusItemsSuppressedComp statusItemsSuppressedComp;

        [MyCmpAdd]
        private NotificationsSuppressedComp notificationsSuppressedComp;

        protected override void OnPrefabInit()
        {
            Subscribe((int)GameHashes.RefreshUserMenu, _ => OnRefreshUserMenu());
        }

        private void OnRefreshUserMenu()
        {
            if (AreSuppressable())
                AddButton(SuppressStrings.SuppressButtonName, OnSuppressClick, GetSuppressableString);

            if (AreSuppressed())
                AddButton(SuppressStrings.ClearButtonName, OnClearClick, GetSuppressedString);
        }

        private void AddButton(string text, System.Action onClick, Func<string> getTooltip)
        {
            if (Game.Instance == null || Game.Instance.userMenu == null)
                return;

            Game.Instance.userMenu.AddButton(gameObject, new KIconButtonMenu.ButtonInfo(
                "action_building_disabled",
                text,
                onClick,
                global::Action.NumActions,
                null,
                null,
                null,
                getTooltip(),
                true));
        }

        internal virtual bool AreSuppressable()
        {
            return (statusItemsSuppressedComp != null && statusItemsSuppressedComp.GetSuppressableStatusItems().Any())
                || (notificationsSuppressedComp != null && notificationsSuppressedComp.GetSuppressableNotifications().Any());
        }

        internal virtual bool AreSuppressed()
        {
            return (statusItemsSuppressedComp != null && statusItemsSuppressedComp.suppressedStatusItemTitles.Any())
                || (notificationsSuppressedComp != null && notificationsSuppressedComp.suppressedNotifications.Any());
        }

        internal virtual void OnSuppressClick()
        {
            notificationsSuppressedComp?.SuppressNotifications();
            statusItemsSuppressedComp?.SuppressStatusItems();
        }

        internal virtual void OnClearClick()
        {
            notificationsSuppressedComp?.UnsupressNotifications();
            statusItemsSuppressedComp?.UnsuppressStatusItems();
        }

        internal virtual string GetSuppressableString()
        {
            return SuppressStrings.SuppressButtonTooltip + Environment.NewLine
                + FormatItems(SuppressStrings.StatusLabel, statusItemsSuppressedComp.GetSuppressableStatusItems().Select(x => x.Name).ToList())
                + FormatItems(SuppressStrings.NotificationLabel, notificationsSuppressedComp.GetSuppressableNotifications().Select(x => x.titleText).ToList());
        }

        internal virtual string GetSuppressedString()
        {
            return SuppressStrings.ClearButtonTooltip + Environment.NewLine
                + FormatItems(SuppressStrings.StatusLabel, statusItemsSuppressedComp.suppressedStatusItemTitles)
                + FormatItems(SuppressStrings.NotificationLabel, notificationsSuppressedComp.suppressedNotifications);
        }

        private static string FormatItems(string label, List<string> items)
        {
            if (items == null || items.Count == 0)
                return string.Empty;

            return Environment.NewLine + label + Environment.NewLine + string.Join(Environment.NewLine, items) + Environment.NewLine;
        }
    }

    internal class BuildingSuppressionButton : SuppressionButton
    {
        [MyCmpAdd]
        private CopyBuildingSettings copyBuildingSettings;

        [MyCmpAdd]
        private BuildingHealthSuppressedComp buildingHealthSuppressedComp;

        [MyCmpGet]
        private BuildingHP buildingHP;

        internal override bool AreSuppressable()
        {
            return base.AreSuppressable() || (buildingHP != null && buildingHP.NeedsRepairs && !buildingHealthSuppressedComp.HideDmgBar);
        }

        internal override bool AreSuppressed()
        {
            return base.AreSuppressed() || (buildingHealthSuppressedComp != null && buildingHealthSuppressedComp.HideDmgBar);
        }

        internal override string GetSuppressableString()
        {
            string text = base.GetSuppressableString();
            if (buildingHP != null && buildingHP.NeedsRepairs && !buildingHealthSuppressedComp.HideDmgBar)
                text += SuppressStrings.DamageBarLabel;
            return text;
        }

        internal override string GetSuppressedString()
        {
            string text = base.GetSuppressedString();
            if (buildingHealthSuppressedComp != null && buildingHealthSuppressedComp.HideDmgBar)
                text += SuppressStrings.DamageBarLabel;
            return text;
        }

        internal override void OnClearClick()
        {
            base.OnClearClick();
            buildingHealthSuppressedComp?.SetDamageBar(false);
        }

        internal override void OnSuppressClick()
        {
            base.OnSuppressClick();
            if (buildingHP != null && buildingHP.NeedsRepairs)
                buildingHealthSuppressedComp?.SetDamageBar(true);
        }
    }

    internal class EntitySuppressionButton : SuppressionButton
    {
        [MyCmpAdd]
        private CopyEntitySettings copyEntitySettings;
    }

    internal class CritterSuppressionButton : EntitySuppressionButton
    {
        protected override void OnPrefabInit()
        {
            base.OnPrefabInit();
            Subscribe((int)GameHashes.SpawnedFrom, OnSpawnedFrom);
            Subscribe((int)GameHashes.LayEgg, OnLayEgg);
        }

        private void OnSpawnedFrom(object baby)
        {
            gameObject.Trigger((int)GameHashes.CopySettings, baby);
        }

        private void OnLayEgg(object eggObj)
        {
            var egg = eggObj as GameObject;
            if (egg == null)
                return;

            var nComp = egg.AddOrGet<NotificationsSuppressedComp>();
            var sComp = egg.AddOrGet<StatusItemsSuppressedComp>();
            nComp.Init();
            sComp.Init();
            nComp.OnCopySettings(gameObject);
            sComp.OnCopySettings(gameObject);
        }
    }

    internal class CopyEntitySettings : KMonoBehaviour
    {
        protected override void OnPrefabInit()
        {
            base.OnPrefabInit();
            Subscribe((int)GameHashes.RefreshUserMenu, _ => OnRefreshUserMenu());
        }

        private void OnRefreshUserMenu()
        {
            if (Game.Instance == null || Game.Instance.userMenu == null)
                return;

            Enum.TryParse("BuildingUtility1", out global::Action shortcut);
            Game.Instance.userMenu.AddButton(gameObject, new KIconButtonMenu.ButtonInfo(
                "action_mirror",
                UI.USERMENUACTIONS.COPY_BUILDING_SETTINGS.NAME,
                ActivateCopyTool,
                shortcut,
                null,
                null,
                null,
                UI.USERMENUACTIONS.COPY_BUILDING_SETTINGS.TOOLTIP,
                true));
        }

        private void ActivateCopyTool()
        {
            if (CopyEntitySettingsTool.instance != null)
            {
                CopyEntitySettingsTool.instance.SetSourceObject(gameObject);
                CopyEntitySettingsTool.instance.Activate();
            }
        }
    }

    internal class CopyEntitySettingsTool : DragTool
    {
        public static CopyEntitySettingsTool instance;
        private readonly List<int> cells = new List<int>();
        private GameObject sourceGameObject;

        public void SetSourceObject(GameObject go) => sourceGameObject = go;

        public void Activate() => PlayerController.Instance.ActivateTool(this);

        private static readonly AccessTools.FieldRef<DragTool, Texture2D> BoxCursorRef =
            AccessTools.FieldRefAccess<DragTool, Texture2D>("boxCursor");
        private static readonly AccessTools.FieldRef<DragTool, GameObject> AreaVisualizerRef =
            AccessTools.FieldRefAccess<DragTool, GameObject>("areaVisualizer");
        private static readonly AccessTools.FieldRef<DragTool, GameObject> AreaVisualizerTextPrefabRef =
            AccessTools.FieldRefAccess<DragTool, GameObject>("areaVisualizerTextPrefab");

        protected override void OnPrefabInit()
        {
            base.OnPrefabInit();
            instance = this;
            if (CopySettingsTool.Instance == null)
                return;

            BoxCursorRef(this) = BoxCursorRef(CopySettingsTool.Instance);
            var av = Util.KInstantiate(AreaVisualizerRef(CopySettingsTool.Instance), gameObject, "CopyEntitySettingsToolAreaVisualizer");
            av.SetActive(false);
            areaVisualizerSpriteRenderer = av.GetComponent<SpriteRenderer>();
            AreaVisualizerRef(this) = av;
            AreaVisualizerTextPrefabRef(this) = AreaVisualizerTextPrefabRef(CopySettingsTool.Instance);
            visualizer = CopySettingsTool.Instance.visualizer;

            var htc = gameObject.AddComponent<HoverTextConfiguration>();
            var srcHtc = CopySettingsTool.Instance.gameObject.GetComponent<HoverTextConfiguration>();
            if (srcHtc != null)
            {
                htc.ToolNameStringKey = srcHtc.ToolNameStringKey;
                htc.ActionStringKey = srcHtc.ActionStringKey;
                htc.ActionName = srcHtc.ActionName;
                htc.ToolName = srcHtc.ToolName;
            }
        }

        protected override void OnDragTool(int cell, int distFromOrigin)
        {
            if (sourceGameObject != null && Grid.IsValidCell(cell) && !cells.Contains(cell))
                cells.Add(cell);
        }

        protected override void OnDragComplete(Vector3 cursorDown, Vector3 cursorUp)
        {
            if (sourceGameObject == null)
                return;

            if (sourceGameObject.GetComponent<CreatureBrain>() != null)
                CopySettings<CreatureBrain>(Components.Brains, kmb => kmb.isSpawned && !kmb.HasTag(GameTags.Dead));
            if (sourceGameObject.GetComponent<Uprootable>() != null)
                CopySettings<Uprootable>(Components.Uprootables);
            if (sourceGameObject.GetComponent<MinionIdentity>() != null)
                CopySettings<MinionIdentity>(Components.MinionIdentities);
            if (sourceGameObject.GetComponent<Geyser>() != null)
                CopySettings<Geyser>(Components.Geysers.GetItems(sourceGameObject.GetMyWorldId()));
        }

        public override void OnLeftClickDown(Vector3 cursor_pos)
        {
            base.OnLeftClickDown(cursor_pos);
            cells.Clear();
        }

        protected override void OnDeactivateTool(InterfaceTool new_tool)
        {
            base.OnDeactivateTool(new_tool);
            sourceGameObject = null;
        }

        private void CopySettings<T>(IEnumerable cmps, Func<KMonoBehaviour, bool> predicate = null) where T : KMonoBehaviour
        {
            if (cmps == null)
                return;

            foreach (object cmp in cmps)
            {
                if (cmp is T target && target != null && (predicate == null || predicate(target)) && cells.Contains(Grid.PosToCell(target)))
                {
                    var go = target.gameObject;
                    go.Trigger((int)GameHashes.CopySettings, sourceGameObject);
                    PopFXManager.Instance?.SpawnFX(PopFXManager.Instance.sprite_Plus, UI.COPIED_SETTINGS, go.transform, new Vector3(0f, 0.5f, 0f));
                }
            }
        }
    }
}

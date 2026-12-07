using Newtonsoft.Json;
using PeterHan.PLib.Options;

namespace OniModulePlannerMod
{
    [JsonObject(MemberSerialization.OptIn)]
    [ModInfo("https://github.com/wzx-0/noOxygenCalculator")]
    [RestartRequired]
    public sealed class ModOptions : SingletonOptions<ModOptions>
    {
        [Option("默认显示单位 (kg/周期)", "勾选使用 kg/周期，取消勾选则默认使用 g/秒。")]
        [JsonProperty]
        public bool DefaultKgPerCycle { get; set; } = true;

        [Option("自动检测存档 DLC", "打开规划器时自动根据当前存档启用的 DLC 更新可用配方列表。")]
        [JsonProperty]
        public bool AutoDetectSaveDlcs { get; set; } = true;

        [Option("启用快捷键 Alt+P", "允许在游戏内按 Alt+P 快速打开或关闭模块产出规划器。")]
        [JsonProperty]
        public bool EnableAltPHotkey { get; set; } = true;

        [Option("打开规划器时暂停游戏", "点击菜单按钮或按快捷键打开规划器窗口时自动暂停游戏，关闭后恢复之前的运行状态。")]
        [JsonProperty]
        public bool PauseGameOnOpen { get; set; } = true;
    }
}

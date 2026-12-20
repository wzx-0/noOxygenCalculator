using Newtonsoft.Json;
using PeterHan.PLib.Options;

namespace OniPersonalQoLPack
{
    /// <summary>
    /// 个人实用功能整合包（18 合 1）统一全中文配置。
    /// 所有子模块均可独立开关，关闭的模块在启动时不注册 Harmony 补丁，实现零开销与故障隔离。
    /// </summary>
    [RestartRequired]
    [JsonObject(MemberSerialization.OptIn)]
    [ConfigFile(SharedConfigLocation: false)]
    public sealed class ModOptions : SingletonOptions<ModOptions>
    {
        private const string CAT_PRINTING = "1. 打印舱与小人生成";
        private const string CAT_BUILDING = "2. 建造、拆除与范围";
        private const string CAT_AI_FETCH = "3. 复制人 AI、搬运与训练";
        private const string CAT_UI_CAM = "4. 界面、镜头与研究";
        private const string CAT_SANDBOX = "5. 沙盒、成就与防崩保护";

        // ==================== 1. 打印舱与小人生成 ====================

        [Option("打印舱支持选小人类型与单卡重抽（修复点击无效）",
            "在打印舱界面启用单卡重抽、普通/仿生小人类型下拉框与兴趣下拉框，并修复原 PrintingPodRefresh 下拉菜单点击无效及拦截 PrintListSelect 全部刷新的冲突。",
            CAT_PRINTING)]
        [JsonProperty]
        public bool EnablePrintingPodDupeSelector { get; set; } = true;

        [Option("启用小人属性/兴趣/特质定制（原 Always3Interests）",
            "自定义开局与打印舱小人的兴趣数量、属性点、正负面特质数与打印舱初始技能点。",
            CAT_PRINTING)]
        [JsonProperty]
        public bool EnableAlways3Interests { get; set; } = true;

        [Option("随机兴趣数量",
            "开启后保持原版随机兴趣数量（1~3 个）；关闭后强制固定为下方设定的兴趣数量。",
            CAT_PRINTING)]
        [JsonProperty]
        public bool RandomNumberOfInterests { get; set; } = true;

        [Option("固定兴趣数量",
            "仅在关闭“随机兴趣数量”时生效，设定每个普通复制人的固定兴趣个数（0~6）。",
            CAT_PRINTING)]
        [Limit(0, 6)]
        [JsonProperty]
        public int NumberOfInterests { get; set; } = 5;

        [Option("1 项兴趣时的属性点",
            "复制人拥有 1 项兴趣时获得的初始属性点加成（0~50）。",
            CAT_PRINTING)]
        [Limit(0, 50)]
        [JsonProperty]
        public int PointsWhen1Interest { get; set; } = 20;

        [Option("2 项兴趣时的属性点",
            "复制人拥有 2 项兴趣时获得的初始属性点加成（0~50）。",
            CAT_PRINTING)]
        [Limit(0, 50)]
        [JsonProperty]
        public int PointsWhen2Interest { get; set; } = 20;

        [Option("3 项兴趣时的属性点",
            "复制人拥有 3 项兴趣时获得的初始属性点加成（0~50）。",
            CAT_PRINTING)]
        [Limit(0, 50)]
        [JsonProperty]
        public int PointsWhen3Interest { get; set; } = 20;

        [Option("超过 3 项兴趣时的属性点",
            "复制人拥有超过 3 项兴趣时获得的初始属性点加成（0~50）。",
            CAT_PRINTING)]
        [Limit(0, 50)]
        [JsonProperty]
        public int PointsWhenMoreThan3Interest { get; set; } = 20;

        [Option("正面特质数量",
            "每个普通复制人生成的正面特质数量（0~5）。",
            CAT_PRINTING)]
        [Limit(0, 5)]
        [JsonProperty]
        public int NumberOfGoodTraits { get; set; } = 5;

        [Option("负面特质数量",
            "每个普通复制人生成的负面特质数量（0~5）。",
            CAT_PRINTING)]
        [Limit(0, 5)]
        [JsonProperty]
        public int NumberOfBadTraits { get; set; } = 0;

        [Option("禁用喜悦反应",
            "开启后复制人不再具有喜悦反应特质。",
            CAT_PRINTING)]
        [JsonProperty]
        public bool DisableJoyTrait { get; set; } = false;

        [Option("禁用压力反应",
            "开启后复制人不再具有压力反应特质。",
            CAT_PRINTING)]
        [JsonProperty]
        public bool DisableStressTrait { get; set; } = false;

        [Option("打印舱新小人初始技能点数",
            "从打印舱打印出的新复制人自带的初始技能点数（0~5，原版为 1）。",
            CAT_PRINTING)]
        [Limit(0, 5)]
        [JsonProperty]
        public int StartingLevelOnPrintingPod { get; set; } = 5;

        [Option("打印舱默认不刷普通生物小人",
            "仅在启用仿生 DLC 时生效；若手动在下拉框选择“普通复制人”，仍会尊重你的手动选择。",
            CAT_PRINTING)]
        [JsonProperty]
        public bool DisableBiologicDuplicants { get; set; } = false;

        [Option("打印舱默认不刷仿生小人",
            "仅在启用仿生 DLC 时生效；若手动在下拉框选择“仿生复制人”，仍会尊重你的手动选择。",
            CAT_PRINTING)]
        [JsonProperty]
        public bool DisableBionicDuplicants { get; set; } = false;

        // ==================== 2. 建造、拆除与范围 ====================

        [Option("启用全建筑自由旋转（原 Rotate Everything）",
            "允许旋转绝大多数原版不可旋转的建筑，并同步修正灯光、泵、门禁、扫地机、牧场等朝向。",
            CAT_BUILDING)]
        [JsonProperty]
        public bool EnableRotateEverything { get; set; } = true;

        [Option("启用连锁拆除·U60修复版（原 ChainedDeconstruction）",
            "拆除一个已标记拆除的相连建筑时，自动连锁拆除所有相邻的同类已标记拆除建筑。",
            CAT_BUILDING)]
        [JsonProperty]
        public bool EnableChainedDeconstruction { get; set; } = true;

        [Option("连锁拆除：允许全部建筑类型",
            "开启后任意同类建筑均可连锁拆除；关闭时仅对梯子、塑料梯、消防滑杆、运输管与脚手架生效。",
            CAT_BUILDING)]
        [JsonProperty]
        public bool ChainedDeconstructAllBuildings { get; set; } = false;

        [Option("启用显示建筑作用范围（原 Show Building Ranges）",
            "建造或选中自动清扫器、传感器、望远镜、矿机等建筑时高亮显示其有效覆盖范围。",
            CAT_BUILDING)]
        [JsonProperty]
        public bool EnableShowRange { get; set; } = true;

        [Option("启用全额挖掘掉落 100%（原 Full Miner Yield）",
            "挖掘自然方块时 100% 掉落质量（原版仅掉落 50%）。",
            CAT_BUILDING)]
        [JsonProperty]
        public bool EnableFullMinerYield { get; set; } = true;

        [Option("启用超级堆肥堆（原 超级堆肥堆）",
            "大幅提升堆肥堆转化速度（1000g/s 产出泥土）。",
            CAT_BUILDING)]
        [JsonProperty]
        public bool EnableSuperCompost { get; set; } = true;

        [Option("启用清理地板视觉杂物（原 Clean Floors）",
            "隐藏瓷砖表面多余的杂草/碎石凸起装饰，使地板更整洁。",
            CAT_BUILDING)]
        [JsonProperty]
        public bool EnableCleanFloors { get; set; } = true;

        [Option("清理地板：隐藏外角装饰",
            "隐藏瓷砖外边角的装饰凸起（默认开启）。",
            CAT_BUILDING)]
        [JsonProperty]
        public bool CleanFloorsRemoveOutsideCorners { get; set; } = true;

        [Option("清理地板：隐藏内角装饰",
            "隐藏瓷砖内边角的装饰凸起。",
            CAT_BUILDING)]
        [JsonProperty]
        public bool CleanFloorsRemoveInsideCorners { get; set; } = false;

        [Option("清理地板：内角绘制于顶面下方",
            "将内角装饰绘制在顶面贴图之下，减少视觉突兀。",
            CAT_BUILDING)]
        [JsonProperty]
        public bool CleanFloorsCornersBelowTops { get; set; } = false;

        // ==================== 3. 复制人 AI、搬运与训练 ====================

        [Option("启用洗手池排队（原 Queue For Sinks）",
            "当洗手池/洗手盆被占用时，其他复制人会自觉排队洗手而非直接跳过。",
            CAT_AI_FETCH)]
        [JsonProperty]
        public bool EnableQueueForSink { get; set; } = true;

        [Option("启用掉落沙土自动挖掘（原 Falling Sand）",
            "沙子、泥土、雪等不稳定方块掉落掩埋时自动添加挖掘指令。",
            CAT_AI_FETCH)]
        [JsonProperty]
        public bool EnableFallingSand { get; set; } = true;

        [Option("启用高效搬运补料（原 Efficient Supply）",
            "优化搬运阈值，避免复制人为了极少量缺口频繁长途往返补料。",
            CAT_AI_FETCH)]
        [JsonProperty]
        public bool EnableEfficientFetch { get; set; } = true;

        [Option("高效搬运：最小补料比例 (%)",
            "除非没有其他足够大的材料堆，否则至少达到该比例的缺口才触发补料（0~100，默认 25）。",
            CAT_AI_FETCH)]
        [Limit(0, 100)]
        [JsonProperty]
        public int EfficientFetchMinPercent { get; set; } = 25;

        [Option("启用伤员自动去医疗床（原 Wounded Go To Med Bed）",
            "复制人受伤时自动分配空闲医疗床/分诊床并前往治疗，痊愈后自动取消分配。",
            CAT_AI_FETCH)]
        [JsonProperty]
        public bool EnableWoundedGoToMedBed { get; set; } = true;

        [Option("启用人力发电机全属性经验（原 ManualGeneratorMod）",
            "复制人在人力发电机跑步发电时，同时获得建造/挖掘/机械/运动/学习/烹饪/医疗/力量/艺术/农业/畜牧全属性经验。",
            CAT_AI_FETCH)]
        [JsonProperty]
        public bool EnableManualGeneratorAllExp { get; set; } = true;

        [Option("人力发电机全属性经验倍率",
            "人力发电机获取全属性经验的速度倍率（1.0~10.0）。",
            CAT_AI_FETCH)]
        [Limit(1.0, 10.0)]
        [JsonProperty]
        public float ManualGeneratorExpRate { get; set; } = 1f;

        // ==================== 4. 界面、镜头与研究 ====================

        [Option("启用更大镜头缩放（原 Bigger Camera Zoom Out）",
            "解除相机最大拉远限制并扩展星图缩放范围，方便全局观察基地。",
            CAT_UI_CAM)]
        [JsonProperty]
        public bool EnableBiggerCameraZoomOut { get; set; } = true;

        [Option("镜头最大拉远距离",
            "主世界相机最大正交尺寸（原版约 40，默认 200）。",
            CAT_UI_CAM)]
        [Limit(40f, 350f)]
        [JsonProperty]
        public float MaxCameraZoomOut { get; set; } = 200f;

        [Option("启用科技树 Shift 排队（原 Research Queue）",
            "在研究界面按住 Shift 点击多项科技可按顺序排队研究并显示序号。",
            CAT_UI_CAM)]
        [JsonProperty]
        public bool EnableResearchQueue { get; set; } = true;

        [Option("启用屏蔽建筑通知（原 Suppress Notifications）",
            "为建筑提供“屏蔽警告图标”按钮，并支持复制屏蔽设置与批量屏蔽工具。",
            CAT_UI_CAM)]
        [JsonProperty]
        public bool EnableSuppressNotifications { get; set; } = true;

        // ==================== 5. 沙盒、成就与防崩保护 ====================

        [Option("启用沙盒自由开关与成就解锁（原 RemoveSandboxLock + AchievementEnabler）",
            "允许在游戏选项中随时开启/关闭沙盒模式，同时保持 Steam 成就正常解锁。",
            CAT_SANDBOX)]
        [JsonProperty]
        public bool EnableSandboxAndAchievements { get; set; } = true;

        [Option("启用地基渲染防崩补丁（原 FixGroundRendererMarkDirty）",
            "拦截 GroundRenderer.MarkDirty 在无效格或空引用时的崩溃异常。",
            CAT_SANDBOX)]
        [JsonProperty]
        public bool EnableGroundRendererFix { get; set; } = true;
    }
}

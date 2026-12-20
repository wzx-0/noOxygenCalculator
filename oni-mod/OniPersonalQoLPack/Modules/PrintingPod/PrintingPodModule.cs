using System;
using System.Collections.Generic;
using Database;
using HarmonyLib;
using Klei.AI;
using TUNING;
using UnityEngine;

namespace OniPersonalQoLPack.Modules.PrintingPod
{
    /// <summary>
    /// 打印舱与小人生成整合模块：
    /// 1. 替代并彻底修复 PrintingPodRefresh (2841963310)：
    ///    - 不再拦截 ImmigrantScreen.OnRejectAll，与 PrintListSelect 的“全部刷新”零冲突；
    ///    - 在打印舱启用单卡重抽、普通/仿生小人类型下拉框与兴趣下拉框；
    ///    - 将 modelDropDown / archetypeDropDown 的 targetDropDownContainer 绑定到 ImmigrantScreen 根节点，
    ///      并在 Open 时置于最顶层，彻底解决“点击小人类型无效/下拉框被遮挡”问题；
    ///    - 修正打印舱内重抽的 is_starter 参数为 false，保留打印舱规则。
    /// 2. 合并并汉化 Always3Interests (1717999057)：
    ///    - 全中文配置，默认继承个人设置；
    ///    - 修复屏蔽仿生/普通小人与下拉框组合可能清空 permittedModels 的崩溃隐患。
    /// </summary>
    internal static class PrintingPodModule
    {
        private static readonly AccessTools.FieldRef<CharacterContainer, DropDown> ModelDropDownRef =
            AccessTools.FieldRefAccess<CharacterContainer, DropDown>("modelDropDown");

        private static readonly AccessTools.FieldRef<CharacterContainer, DropDown> ArchetypeDropDownRef =
            AccessTools.FieldRefAccess<CharacterContainer, DropDown>("archetypeDropDown");

        private static readonly AccessTools.FieldRef<CharacterContainer, CharacterSelectionController> ControllerRef =
            AccessTools.FieldRefAccess<CharacterContainer, CharacterSelectionController>("controller");

        private static readonly AccessTools.FieldRef<CharacterSelectionController, List<ITelepadDeliverableContainer>> ContainersRef =
            AccessTools.FieldRefAccess<CharacterSelectionController, List<ITelepadDeliverableContainer>>("containers");

        public static void Register(Harmony harmony, ModOptions cfg)
        {
            if (cfg.EnablePrintingPodDupeSelector)
            {
                ModEntry.PatchClasses(harmony,
                    typeof(ImmigrantScreen_Initialize_Patch),
                    typeof(CharacterContainer_Reshuffle_Patch),
                    typeof(DropDown_Open_Patch));
            }

            if (cfg.EnableAlways3Interests)
            {
                ApplyAptitudeAttributeBonuses(cfg);
                ModEntry.PatchClasses(harmony,
                    typeof(GenerateAptitudes_Patch),
                    typeof(GenerateTraits_Patch),
                    typeof(HeadquartersConfig_StartingSkillPoints_Patch),
                    typeof(CharacterContainer_GenerateCharacter_Patch));
            }
        }

        private static void ApplyAptitudeAttributeBonuses(ModOptions cfg)
        {
            int p1 = Mathf.Clamp(cfg.PointsWhen1Interest, 0, 50);
            int p2 = Mathf.Clamp(cfg.PointsWhen2Interest, 0, 50);
            int p3 = Mathf.Clamp(cfg.PointsWhen3Interest, 0, 50);
            int pMore = Mathf.Clamp(cfg.PointsWhenMoreThan3Interest, 0, 50);

            int[] bonuses =
            {
                p1, p2, p3, pMore, pMore, pMore, pMore, pMore, pMore, pMore, pMore
            };

            Traverse.Create<DUPLICANTSTATS>().Field<int[]>("APTITUDE_ATTRIBUTE_BONUSES").Value = bonuses;
        }

        private static void ConfigureDropDownForScreen(DropDown dropDown, GameObject targetRoot)
        {
            if (dropDown == null || targetRoot == null)
                return;

            dropDown.targetDropDownContainer = targetRoot;

            if (dropDown.openButton != null)
            {
                dropDown.openButton.isInteractable = true;
            }

            var cg = dropDown.GetComponentInParent<CanvasGroup>();
            if (cg != null)
            {
                cg.interactable = true;
                cg.blocksRaycasts = true;
            }

            if (dropDown.scrollRect != null)
            {
                dropDown.scrollRect.transform.SetParent(targetRoot.transform, false);
                dropDown.scrollRect.transform.SetAsLastSibling();
            }
        }

        [HarmonyPatch(typeof(ImmigrantScreen), "Initialize")]
        private static class ImmigrantScreen_Initialize_Patch
        {
            private static void Postfix(ImmigrantScreen __instance)
            {
                if (__instance == null || !ModOptions.Instance.EnablePrintingPodDupeSelector)
                    return;

                var containers = ContainersRef(__instance);
                if (containers == null)
                    return;

                GameObject targetRoot = __instance.gameObject;
                for (int i = 0; i < containers.Count; i++)
                {
                    if (!(containers[i] is CharacterContainer cc) || cc == null)
                        continue;

                    cc.SetReshufflingState(true);
                    ConfigureDropDownForScreen(ModelDropDownRef(cc), targetRoot);
                    ConfigureDropDownForScreen(ArchetypeDropDownRef(cc), targetRoot);
                }
            }
        }

        [HarmonyPatch(typeof(CharacterContainer), nameof(CharacterContainer.Reshuffle))]
        private static class CharacterContainer_Reshuffle_Patch
        {
            private static void Prefix(CharacterContainer __instance, ref bool is_starter)
            {
                if (__instance == null || !ModOptions.Instance.EnablePrintingPodDupeSelector)
                    return;

                var ctrl = ControllerRef(__instance);
                if (ctrl != null && !ctrl.IsStarterMinion)
                {
                    // 打印舱内点单卡重抽、切换普通/仿生小人或兴趣时，严格保持打印舱小人规则
                    is_starter = false;
                }
            }
        }

        [HarmonyPatch(typeof(DropDown), nameof(DropDown.Open))]
        private static class DropDown_Open_Patch
        {
            private static void Prefix(DropDown __instance)
            {
                if (__instance == null || !ModOptions.Instance.EnablePrintingPodDupeSelector)
                    return;

                if (__instance.targetDropDownContainer == null && ImmigrantScreen.instance != null &&
                    __instance.GetComponentInParent<ImmigrantScreen>() != null)
                {
                    __instance.targetDropDownContainer = ImmigrantScreen.instance.gameObject;
                }
            }

            private static void Postfix(DropDown __instance)
            {
                if (__instance == null || __instance.scrollRect == null || !ModOptions.Instance.EnablePrintingPodDupeSelector)
                    return;

                if (__instance.GetComponentInParent<ImmigrantScreen>() != null)
                {
                    __instance.scrollRect.transform.SetAsLastSibling();
                }
            }
        }

        // ==================== Always3Interests 核心逻辑（全中文 + 安全兜底） ====================

        [HarmonyPatch(typeof(CharacterContainer), nameof(CharacterContainer.GenerateCharacter))]
        private static class CharacterContainer_GenerateCharacter_Patch
        {
            private static void Prefix(bool is_starter, ref List<Tag> ___permittedModels)
            {
                var cfg = ModOptions.Instance;
                if (!cfg.EnableAlways3Interests || is_starter || ___permittedModels == null || ___permittedModels.Count <= 1)
                    return;

                if (!Game.IsDlcActiveForCurrentSave(DlcManager.DLC3_ID))
                    return;

                // 复制新列表避免污染 CharacterContainer.allMinionModels 共享引用，且确保过滤后非空
                var filtered = new List<Tag>(___permittedModels);
                if (cfg.DisableBionicDuplicants && filtered.Count > 1)
                    filtered.Remove(GameTags.Minions.Models.Bionic);
                if (cfg.DisableBiologicDuplicants && filtered.Count > 1)
                    filtered.Remove(GameTags.Minions.Models.Standard);

                if (filtered.Count > 0)
                    ___permittedModels = filtered;
            }
        }

        [HarmonyPatch(typeof(MinionStartingStats), "GenerateAptitudes")]
        private static class GenerateAptitudes_Patch
        {
            private static bool Prefix(MinionStartingStats __instance, string guaranteedAptitudeID)
            {
                var cfg = ModOptions.Instance;
                if (!cfg.EnableAlways3Interests)
                    return true;

                if (__instance.personality.model == BionicMinionConfig.MODEL)
                    return true;

                if (cfg.RandomNumberOfInterests)
                    return true;

                int count = Mathf.Clamp(cfg.NumberOfInterests, 0, 6);
                var skillGroups = new List<SkillGroup>(Db.Get().SkillGroups.resources);
                skillGroups.RemoveAll(match => !match.allowAsAptitude);
                skillGroups.Shuffle();

                if (!string.IsNullOrEmpty(guaranteedAptitudeID))
                {
                    var guaranteed = Db.Get().SkillGroups.Get(guaranteedAptitudeID);
                    if (guaranteed != null)
                    {
                        __instance.skillAptitudes.Add(guaranteed, DUPLICANTSTATS.APTITUDE_BONUS);
                        skillGroups.Remove(guaranteed);
                        count--;
                    }
                }

                for (int i = 0; i < count && i < skillGroups.Count; i++)
                {
                    __instance.skillAptitudes.Add(skillGroups[i], DUPLICANTSTATS.APTITUDE_BONUS);
                }

                return false;
            }
        }

        [HarmonyPatch(typeof(HeadquartersConfig), nameof(HeadquartersConfig.ConfigureBuildingTemplate))]
        private static class HeadquartersConfig_StartingSkillPoints_Patch
        {
            private static void Postfix(GameObject go)
            {
                var cfg = ModOptions.Instance;
                if (!cfg.EnableAlways3Interests || go == null)
                    return;

                var telepad = go.AddOrGet<Telepad>();
                telepad.startingSkillPoints = Mathf.Clamp(cfg.StartingLevelOnPrintingPod, 0, 5);
            }
        }

        [HarmonyPatch(typeof(MinionStartingStats), "GenerateTraits")]
        private static class GenerateTraits_Patch
        {
            private static bool Prefix(
                ref int __result,
                MinionStartingStats __instance,
                bool is_starter_minion,
                List<ChoreGroup> disabled_chore_groups,
                string guaranteedAptitudeID = null,
                string guaranteedTraitID = null,
                bool isDebugMinion = false)
            {
                var cfg = ModOptions.Instance;
                if (!cfg.EnableAlways3Interests)
                    return true;

                DUPLICANTSTATS.MAX_TRAITS = 10;
                int statDelta = 0;
                __result = 0;
                var selectedTraits = new List<string>();
                var random = new KRandom();

                var traitsDb = Db.Get().traits;
                __instance.stressTrait = cfg.DisableStressTrait
                    ? traitsDb.Get("None")
                    : traitsDb.Get(__instance.personality.stresstrait);

                __instance.joyTrait = cfg.DisableJoyTrait
                    ? traitsDb.Get("None")
                    : traitsDb.Get(__instance.personality.joyTrait);

                __instance.stickerType = __instance.personality.stickerType;

                var congenital = traitsDb.TryGet(__instance.personality.congenitaltrait);
                __instance.congenitaltrait = (congenital == null || congenital.Name == "None") ? null : congenital;

                void SelectTrait(DUPLICANTSTATS.TraitVal traitVal, Trait trait, bool isPositive)
                {
                    selectedTraits.Add(traitVal.id);
                    statDelta += traitVal.statBonus;
                    __instance.rarityBalance += isPositive ? -traitVal.rarity : traitVal.rarity;
                    __instance.Traits.Add(trait);
                    if (trait.disabledChoreGroups != null)
                    {
                        for (int i = 0; i < trait.disabledChoreGroups.Length; i++)
                            disabled_chore_groups.Add(trait.disabledChoreGroups[i]);
                    }
                }

                if (__instance.personality.model == GameTags.Minions.Models.Bionic)
                {
                    var bugTrait = DUPLICANTSTATS.BIONICBUGTRAITS.GetRandom();
                    SelectTrait(bugTrait, traitsDb.Get(bugTrait.id), false);

                    DUPLICANTSTATS.TraitVal upgradeTrait;
                    if (guaranteedAptitudeID == null)
                    {
                        upgradeTrait = DUPLICANTSTATS.BIONICUPGRADETRAITS.GetRandom();
                    }
                    else
                    {
                        var compat = Traverse.Create(__instance)
                            .Method("GetBionicTraitsCompatibleWithArchetype", new object[] { guaranteedAptitudeID })
                            .GetValue<List<DUPLICANTSTATS.TraitVal>>();
                        upgradeTrait = (compat != null && compat.Count > 0)
                            ? compat.GetRandom()
                            : DUPLICANTSTATS.BIONICUPGRADETRAITS.GetRandom();
                    }

                    SelectTrait(upgradeTrait, traitsDb.Get(upgradeTrait.id), true);
                    __result = statDelta;
                    return false;
                }

                bool TryAddTrait(List<DUPLICANTSTATS.TraitVal> possibilities, bool positiveTrait)
                {
                    if (__instance.Traits.Count > DUPLICANTSTATS.MAX_TRAITS)
                        return false;

                    int rarity;
                    if (!positiveTrait)
                    {
                        if (DUPLICANTSTATS.rarityDeckActive.Count < 1)
                            DUPLICANTSTATS.rarityDeckActive.AddRange(DUPLICANTSTATS.RARITY_DECK);
                        if (DUPLICANTSTATS.rarityDeckActive.Count == DUPLICANTSTATS.RARITY_DECK.Count)
                            DUPLICANTSTATS.rarityDeckActive.ShuffleSeeded(new KRandom());

                        rarity = DUPLICANTSTATS.rarityDeckActive[DUPLICANTSTATS.rarityDeckActive.Count - 1];
                        DUPLICANTSTATS.rarityDeckActive.RemoveAt(DUPLICANTSTATS.rarityDeckActive.Count - 1);
                    }
                    else
                    {
                        var deck = new List<int>();
                        if (is_starter_minion)
                        {
                            deck.Add(__instance.rarityBalance - 1);
                            deck.Add(__instance.rarityBalance);
                            deck.Add(__instance.rarityBalance);
                            deck.Add(__instance.rarityBalance + 1);
                        }
                        else
                        {
                            deck.Add(__instance.rarityBalance - 2);
                            deck.Add(__instance.rarityBalance - 1);
                            deck.Add(__instance.rarityBalance);
                            deck.Add(__instance.rarityBalance + 1);
                            deck.Add(__instance.rarityBalance + 2);
                        }
                        deck.ShuffleSeeded(new KRandom());
                        rarity = Mathf.Clamp(deck[0], DUPLICANTSTATS.RARITY_COMMON, DUPLICANTSTATS.RARITY_LEGENDARY);
                    }

                    var candidates = new List<DUPLICANTSTATS.TraitVal>(possibilities);
                    for (int i = candidates.Count - 1; i >= 0; i--)
                    {
                        if (candidates[i].rarity != rarity)
                            candidates.RemoveAt(i);
                    }
                    candidates.ShuffleSeeded(new KRandom());

                    var instTraverse = Traverse.Create(__instance);
                    foreach (var item in candidates)
                    {
                        if (!Game.IsCorrectDlcActiveForCurrentSave(item))
                            continue;
                        if (selectedTraits.Contains(item.id))
                            continue;

                        var trait = traitsDb.TryGet(item.id);
                        if (trait == null)
                            continue;
                        if (isDebugMinion && trait.disabledChoreGroups != null && trait.disabledChoreGroups.Length > 0)
                            continue;
                        if (is_starter_minion && !trait.ValidStarterTrait)
                            continue;
                        if (item.doNotGenerateTrait)
                            continue;
                        if ((bool)instTraverse.Method("AreTraitAndAptitudesExclusive", new object[] { item, __instance.skillAptitudes }).GetValue())
                            continue;
                        if (is_starter_minion && guaranteedAptitudeID != null &&
                            (bool)instTraverse.Method("AreTraitAndArchetypeExclusive", new object[] { item, guaranteedAptitudeID }).GetValue())
                            continue;
                        if ((bool)instTraverse.Method("AreTraitsMutuallyExclusive", new object[] { item, selectedTraits }).GetValue())
                            continue;

                        SelectTrait(item, trait, positiveTrait);
                        return true;
                    }

                    return false;
                }

                int goodCount = Mathf.Clamp(cfg.NumberOfGoodTraits, 0, 5);
                int badCount = Mathf.Clamp(cfg.NumberOfBadTraits, 0, 5);

                if (!is_starter_minion)
                {
                    if (DUPLICANTSTATS.podTraitConfigurationsActive.Count < 1)
                        DUPLICANTSTATS.podTraitConfigurationsActive.AddRange(DUPLICANTSTATS.POD_TRAIT_CONFIGURATIONS_DECK);
                    if (DUPLICANTSTATS.podTraitConfigurationsActive.Count == DUPLICANTSTATS.POD_TRAIT_CONFIGURATIONS_DECK.Count)
                        DUPLICANTSTATS.podTraitConfigurationsActive.ShuffleSeeded(random);
                    DUPLICANTSTATS.podTraitConfigurationsActive.RemoveAt(DUPLICANTSTATS.podTraitConfigurationsActive.Count - 1);
                }

                if (!string.IsNullOrEmpty(guaranteedTraitID))
                {
                    var tv = DUPLICANTSTATS.GetTraitVal(guaranteedTraitID);
                    if (tv.id == guaranteedTraitID)
                    {
                        var trait = traitsDb.TryGet(tv.id);
                        if (trait != null)
                            SelectTrait(tv, trait, trait.PositiveTrait);
                    }
                }

                if (__instance.congenitaltrait != null)
                {
                    var tv = __instance.congenitaltrait.PositiveTrait
                        ? DUPLICANTSTATS.GOODTRAITS.Find(m => m.id == __instance.congenitaltrait.Id)
                        : DUPLICANTSTATS.BADTRAITS.Find(m => m.id == __instance.congenitaltrait.Id);
                    SelectTrait(tv, __instance.congenitaltrait, __instance.congenitaltrait.PositiveTrait);
                }

                for (int i = 0; i < badCount; i++)
                {
                    for (int attempt = 0; attempt < 99; attempt++)
                    {
                        if (TryAddTrait(DUPLICANTSTATS.BADTRAITS, false))
                            break;
                    }
                }

                for (int i = 0; i < goodCount; i++)
                {
                    for (int attempt = 0; attempt < 99; attempt++)
                    {
                        if (TryAddTrait(DUPLICANTSTATS.GOODTRAITS, true))
                            break;
                    }
                }

                __instance.IsValid = true;
                __result = statDelta;
                return false;
            }
        }
    }
}

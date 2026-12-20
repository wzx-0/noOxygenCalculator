using OniRecipeStockControlMod.Engine;
using UnityEngine;

namespace OniRecipeStockControlMod.Components
{
    /// <summary>
    /// ONI 运行时适配层：识别并读取《真·无限气液库》(piapiFCR / FullCapacityReservoir) 中的真实存量。
    /// 不对 FullCapacityReservoir.dll 产生编译期强依赖，未安装该 Mod 时零开销。
    /// </summary>
    public static class FullReservoirAdapter
    {
        public static Component FindComponent(GameObject go)
        {
            if (go == null)
                return null;

            var components = go.GetComponents<Component>();
            if (components == null || components.Length == 0)
                return null;

            for (int i = 0; i < components.Length; i++)
            {
                var comp = components[i];
                if (comp != null && FullReservoirReflectionHelper.IsFullReservoirType(comp.GetType()))
                    return comp;
            }

            return null;
        }

        public static bool IsFullReservoirBuilding(GameObject go)
        {
            return FindComponent(go) != null;
        }

        /// <summary>
        /// 尝试查询无限储库中指定气液元素的质量 (kg)。
        /// 返回 true 表示已处理该无限储库；若 includesBufferStorages 为 true，调用方应跳过常规 Storage 累加防止重复计数。
        /// </summary>
        public static bool TryGetStoredElementMassKg(
            Component fullReservoirComponent,
            Tag elementTag,
            out float massKg,
            out bool includesBufferStorages)
        {
            massKg = 0f;
            includesBufferStorages = false;

            if (fullReservoirComponent == null || !elementTag.IsValid)
                return false;

            if (!FullReservoirReflectionHelper.TryReadState(
                    fullReservoirComponent,
                    out object rawTagObj,
                    out float totalMassKg,
                    out bool includesBuffers))
            {
                return false;
            }

            if (!(rawTagObj is Tag storedTag) || !storedTag.IsValid)
            {
                // 储库为空或尚未锁定元素时，允许回退扫描常规 Storage 缓冲
                return false;
            }

            if (storedTag != elementTag)
            {
                // 无限储库为单一物质容器：已锁定其他元素时，本元素存量必然为 0，且无需重复扫缓冲
                massKg = 0f;
                includesBufferStorages = true;
                return true;
            }

            massKg = totalMassKg;
            includesBufferStorages = includesBuffers;
            return true;
        }
    }
}

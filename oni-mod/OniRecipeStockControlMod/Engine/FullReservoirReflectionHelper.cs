using System;
using System.Collections.Generic;
using System.Reflection;

namespace OniRecipeStockControlMod.Engine
{
    /// <summary>
    /// 面向《真·无限气液库》(FullCapacityReservoir / piapiFCR) 的零强依赖反射核心与质量钳位工具。
    /// 不直接依赖 Unity/ONI 类型，可在单元测试工程中独立验证。
    /// </summary>
    public static class FullReservoirReflectionHelper
    {
        public const float MaxSafeStockKg = 1e30f;

        private sealed class ReflectedLayout
        {
            public FieldInfo StoredTagField;
            public FieldInfo StoredMassField;
            public MethodInfo TotalMassMethod;
            public bool IsValid => StoredTagField != null && (TotalMassMethod != null || StoredMassField != null);
        }

        private static readonly object CacheLock = new object();
        private static readonly Dictionary<Type, ReflectedLayout> LayoutCache = new Dictionary<Type, ReflectedLayout>();

        /// <summary>
        /// 判断给定组件类型是否为 FullCapacityReservoir.FullReservoir。
        /// </summary>
        public static bool IsFullReservoirType(Type type)
        {
            if (type == null)
                return false;

            string fullName = type.FullName;
            if (string.Equals(fullName, "FullCapacityReservoir.FullReservoir", StringComparison.Ordinal))
                return true;

            return string.Equals(type.Name, "FullReservoir", StringComparison.Ordinal)
                && !string.IsNullOrEmpty(type.Namespace)
                && type.Namespace.IndexOf("FullCapacityReservoir", StringComparison.OrdinalIgnoreCase) >= 0;
        }

        /// <summary>
        /// 将无限储库的 double 质量 (kg) 安全转换为 float，防止 NaN / 负数 / Infinity 污染库存计算。
        /// </summary>
        public static float ClampReservoirMassKg(double rawMassKg)
        {
            if (double.IsNaN(rawMassKg) || rawMassKg <= 0.0)
                return 0f;

            if (double.IsPositiveInfinity(rawMassKg) || rawMassKg >= MaxSafeStockKg)
                return MaxSafeStockKg;

            return (float)rawMassKg;
        }

        /// <summary>
        /// 通过反射读取 FullReservoir 实例当前存储的元素标识与质量 (kg)。
        /// </summary>
        /// <param name="instance">FullReservoir 组件实例</param>
        /// <param name="storedTag">读出的元素 Tag 对象（通常为 ONI 的 Tag struct）</param>
        /// <param name="massKg">安全钳位后的质量 (kg)</param>
        /// <param name="includesBufferStorages">true 表示已调用总质量方法（含主体与 Twin 缓冲 Storage），调用方无需再累加常规 Storage</param>
        public static bool TryReadState(
            object instance,
            out object storedTag,
            out float massKg,
            out bool includesBufferStorages)
        {
            storedTag = null;
            massKg = 0f;
            includesBufferStorages = false;

            if (instance == null)
                return false;

            var layout = GetOrBuildLayout(instance.GetType());
            if (layout == null || !layout.IsValid)
                return false;

            try
            {
                storedTag = layout.StoredTagField.GetValue(instance);

                if (layout.TotalMassMethod != null)
                {
                    object rawTotal = layout.TotalMassMethod.Invoke(instance, null);
                    if (rawTotal is double totalDouble)
                    {
                        massKg = ClampReservoirMassKg(totalDouble);
                        includesBufferStorages = true;
                        return true;
                    }
                }

                if (layout.StoredMassField != null)
                {
                    object rawField = layout.StoredMassField.GetValue(instance);
                    if (rawField is double fieldDouble)
                    {
                        massKg = ClampReservoirMassKg(fieldDouble);
                        includesBufferStorages = false;
                        return true;
                    }
                }
            }
            catch
            {
                storedTag = null;
                massKg = 0f;
                includesBufferStorages = false;
                return false;
            }

            return false;
        }

        private static ReflectedLayout GetOrBuildLayout(Type type)
        {
            lock (CacheLock)
            {
                if (LayoutCache.TryGetValue(type, out var cached))
                    return cached;

                var built = BuildLayout(type);
                LayoutCache[type] = built;
                return built;
            }
        }

        private static ReflectedLayout BuildLayout(Type type)
        {
            const BindingFlags Flags = BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly;
            var layout = new ReflectedLayout();

            var fields = type.GetFields(Flags);
            FieldInfo fallbackTagField = null;
            FieldInfo fallbackDoubleField = null;

            for (int i = 0; i < fields.Length; i++)
            {
                var f = fields[i];
                bool hasSerializeAttr = HasSerializeAttribute(f);

                if (string.Equals(f.FieldType.Name, "Tag", StringComparison.Ordinal))
                {
                    if (hasSerializeAttr && layout.StoredTagField == null)
                        layout.StoredTagField = f;
                    else if (fallbackTagField == null)
                        fallbackTagField = f;
                }
                else if (f.FieldType == typeof(double))
                {
                    if (hasSerializeAttr && layout.StoredMassField == null)
                        layout.StoredMassField = f;
                    else if (fallbackDoubleField == null)
                        fallbackDoubleField = f;
                }
            }

            if (layout.StoredTagField == null)
                layout.StoredTagField = fallbackTagField;
            if (layout.StoredMassField == null)
                layout.StoredMassField = fallbackDoubleField;

            // 查找无参返回 double 的总质量计算方法（如 FullReservoir.d()）
            var methods = type.GetMethods(Flags);
            for (int i = 0; i < methods.Length; i++)
            {
                var m = methods[i];
                if (m.IsSpecialName || m.IsAbstract || m.ContainsGenericParameters)
                    continue;
                if (m.ReturnType != typeof(double))
                    continue;
                if (m.GetParameters().Length != 0)
                    continue;

                layout.TotalMassMethod = m;
                break;
            }

            return layout;
        }

        private static bool HasSerializeAttribute(FieldInfo field)
        {
            var attrs = field.GetCustomAttributes(inherit: false);
            for (int i = 0; i < attrs.Length; i++)
            {
                string attrName = attrs[i].GetType().Name;
                if (string.Equals(attrName, "Serialize", StringComparison.Ordinal)
                    || string.Equals(attrName, "SerializeAttribute", StringComparison.Ordinal)
                    || string.Equals(attrName, "SerializeField", StringComparison.Ordinal))
                {
                    return true;
                }
            }

            return false;
        }
    }
}

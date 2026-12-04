using System;
using System.IO;
using System.Reflection;
using HarmonyLib;
using KMod;
using OniModulePlannerMod.Services;
using PeterHan.PLib.Core;
using PeterHan.PLib.Options;

namespace OniModulePlannerMod
{
    public sealed class ModEntry : UserMod2
    {
        public static string ModDirectory { get; private set; }
        public static CatalogRepository Catalog { get; private set; }
        public static UserModuleStore Store { get; private set; }

        public override void OnLoad(Harmony harmony)
        {
            base.OnLoad(harmony);
            PUtil.InitLibrary();
            new POptions().RegisterOptions(this, typeof(ModOptions));

            ModDirectory = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location) ?? path;
            // Lazy-load catalog & user store on first planner open to add 0 ms to game startup.
            PUtil.LogDebug($"[OniModulePlanner] Ready (lazy init) from {ModDirectory}");
        }

        public static void EnsureInitialized()
        {
            if (Catalog == null || Store == null)
                LoadCatalogAndStore();
        }

        private static void LoadCatalogAndStore()
        {
            try
            {
                var catalogPath = Path.Combine(ModDirectory, "data", "catalog.json");
                if (!File.Exists(catalogPath))
                {
                    PUtil.LogError($"[OniModulePlanner] Missing shared catalog at: {catalogPath}");
                    return;
                }

                Catalog = CatalogRepository.LoadFromFile(catalogPath);

                string configDir = Path.GetDirectoryName(POptions.GetConfigFilePath(typeof(ModOptions))) ?? ModDirectory;
                string userStorePath = Path.Combine(configDir, "user_modules.json");
                bool defaultKg = ModOptions.Instance?.DefaultKgPerCycle ?? true;
                Store = new UserModuleStore(userStorePath, Catalog, defaultKg);

                PUtil.LogDebug($"[OniModulePlanner] Loaded {Catalog.BaseBuildings.Count} base buildings (+{Catalog.IrMergedBuildings.Count - Catalog.BaseBuildings.Count} IR), {Store.Document.CustomModules.Count} user modules.");
            }
            catch (Exception ex)
            {
                PUtil.LogException(ex);
            }
        }
    }
}

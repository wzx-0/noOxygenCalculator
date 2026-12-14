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

                string legacyDir = Path.GetDirectoryName(POptions.GetConfigFilePath(typeof(ModOptions))) ?? ModDirectory;
                string persistentDir = ResolvePersistentConfigDir(legacyDir);
                string userStorePath = Path.Combine(persistentDir, "user_modules.json");
                TryMigrateLegacyUserStore(legacyDir, userStorePath);
                bool defaultKg = ModOptions.Instance?.DefaultKgPerCycle ?? true;
                Store = new UserModuleStore(userStorePath, Catalog, defaultKg);

                PUtil.LogDebug($"[OniModulePlanner] Loaded {Catalog.BaseBuildings.Count} base buildings (+{Catalog.IrMergedBuildings.Count - Catalog.BaseBuildings.Count} IR), {Store.Document.CustomModules.Count} user modules from {userStorePath}.");
            }
            catch (Exception ex)
            {
                PUtil.LogException(ex);
            }
        }

        private static string ResolvePersistentConfigDir(string fallbackDir)
        {
            try
            {
                string modsRoot = KMod.Manager.GetDirectory();
                if (!string.IsNullOrEmpty(modsRoot))
                {
                    string dir = Path.Combine(modsRoot, "config", "OniModulePlanner");
                    Directory.CreateDirectory(dir);
                    return dir;
                }
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] Failed to resolve mods/config directory, falling back to {fallbackDir}: {ex.Message}");
            }
            return fallbackDir;
        }

        private static void TryMigrateLegacyUserStore(string legacyDir, string targetPath)
        {
            try
            {
                if (File.Exists(targetPath))
                    return;

                string[] candidates = { legacyDir, ModDirectory };
                for (int i = 0; i < candidates.Length; i++)
                {
                    string dir = candidates[i];
                    if (string.IsNullOrEmpty(dir))
                        continue;

                    string oldPath = Path.Combine(dir, "user_modules.json");
                    if (string.Equals(Path.GetFullPath(oldPath), Path.GetFullPath(targetPath), StringComparison.OrdinalIgnoreCase))
                        continue;

                    if (File.Exists(oldPath))
                    {
                        File.Copy(oldPath, targetPath, overwrite: false);
                        PUtil.LogDebug($"[OniModulePlanner] Migrated user_modules.json from {oldPath} to {targetPath}");
                        return;
                    }
                }
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] Failed to migrate legacy user_modules.json: {ex.Message}");
            }
        }
    }
}

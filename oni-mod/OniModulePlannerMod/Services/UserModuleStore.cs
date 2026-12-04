using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using OniModulePlannerMod.Models;

namespace OniModulePlannerMod.Services
{
    public sealed class UserModuleStore
    {
        private readonly string _storagePath;
        private readonly CatalogRepository _catalog;

        public PlannerExchangeDocument Document { get; private set; }

        public UserModuleStore(string storagePath, CatalogRepository catalog, bool defaultKgPerCycle = true)
        {
            _storagePath = storagePath;
            _catalog = catalog;
            Document = LoadOrCreate(defaultKgPerCycle);
        }

        private PlannerExchangeDocument LoadOrCreate(bool defaultKgPerCycle)
        {
            try
            {
                if (File.Exists(_storagePath))
                {
                    var raw = File.ReadAllText(_storagePath);
                    var doc = JsonConvert.DeserializeObject<PlannerExchangeDocument>(raw);
                    if (doc != null && doc.CustomModules != null && doc.CustomModules.Count > 0)
                    {
                        EnsureValid(doc);
                        return doc;
                    }
                }
            }
            catch
            {
                // Fall back to fresh document
            }

            var fresh = new PlannerExchangeDocument
            {
                TimeUnit = defaultKgPerCycle ? "kg_per_cycle" : "g_per_sec"
            };

            var defaultTpl = _catalog.AllTemplates.FirstOrDefault(t => t.Id == "spom_rodriguez")
                ?? _catalog.AllTemplates.FirstOrDefault();
            var initialMod = defaultTpl != null
                ? _catalog.CreateCustomModuleFromTemplate(defaultTpl)
                : CreateBlankModule("industrial", "我的自定义模块 #1");

            fresh.CustomModules.Add(initialMod);
            fresh.ActiveCustomModuleId = initialMod.Id;
            return fresh;
        }

        private void EnsureValid(PlannerExchangeDocument doc)
        {
            if (doc.EnabledDlcs == null || doc.EnabledDlcs.Count == 0)
                doc.EnabledDlcs = new List<string> { "base" };
            else if (!doc.EnabledDlcs.Contains("base"))
                doc.EnabledDlcs.Insert(0, "base");

            if (doc.TimeUnit != "g_per_sec" && doc.TimeUnit != "kg_per_cycle")
                doc.TimeUnit = "kg_per_cycle";

            if (doc.CustomModules == null || doc.CustomModules.Count == 0)
                doc.CustomModules = new List<UserCustomModule> { CreateBlankModule("industrial", "我的自定义模块 #1") };

            if (string.IsNullOrEmpty(doc.ActiveCustomModuleId) ||
                !doc.CustomModules.Any(m => m.Id == doc.ActiveCustomModuleId))
            {
                doc.ActiveCustomModuleId = doc.CustomModules[0].Id;
            }
        }

        public UserCustomModule ActiveModule
        {
            get
            {
                var found = Document.CustomModules.FirstOrDefault(m => m.Id == Document.ActiveCustomModuleId);
                return found ?? Document.CustomModules[0];
            }
        }

        public void SetActiveModule(string moduleId)
        {
            if (Document.CustomModules.Any(m => m.Id == moduleId))
            {
                Document.ActiveCustomModuleId = moduleId;
                Save();
            }
        }

        public UserCustomModule CreateBlankModule(string domain = "industrial", string name = null)
        {
            var ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            return new UserCustomModule
            {
                Id = $"umod-{ts}-{Guid.NewGuid().ToString("N").Substring(0, 4)}",
                Name = string.IsNullOrWhiteSpace(name) ? $"新建模块 #{Document?.CustomModules.Count + 1 ?? 1}" : name,
                Domain = domain,
                Notes = "",
                UpdatedAt = System.DateTime.UtcNow.ToString("o")
            };
        }

        public UserCustomModule AddBlankModule(string domain = "industrial", string name = null)
        {
            var mod = CreateBlankModule(domain, name);
            Document.CustomModules.Insert(0, mod);
            Document.ActiveCustomModuleId = mod.Id;
            Save();
            return mod;
        }

        public UserCustomModule AddFromTemplate(ProductionModuleTemplate tpl)
        {
            var mod = _catalog.CreateCustomModuleFromTemplate(tpl);
            Document.CustomModules.Insert(0, mod);
            Document.ActiveCustomModuleId = mod.Id;
            if (tpl.DlcRequired != null)
            {
                foreach (var dlc in tpl.DlcRequired)
                {
                    if (!Document.EnabledDlcs.Contains(dlc))
                        Document.EnabledDlcs.Add(dlc);
                }
            }
            Save();
            return mod;
        }

        public UserCustomModule DuplicateActiveModule()
        {
            var src = ActiveModule;
            var clone = JsonConvert.DeserializeObject<UserCustomModule>(JsonConvert.SerializeObject(src));
            var ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            clone.Id = $"umod-{ts}-{Guid.NewGuid().ToString("N").Substring(0, 4)}";
            clone.Name = $"{src.Name} (副本)";
            clone.UpdatedAt = System.DateTime.UtcNow.ToString("o");
            for (int i = 0; i < clone.Buildings.Count; i++)
                clone.Buildings[i].InstanceId = $"ub-{ts}-{i}";
            for (int i = 0; i < clone.Critters.Count; i++)
                clone.Critters[i].Uid = $"uc-{ts}-{i}";
            for (int i = 0; i < clone.Plants.Count; i++)
                clone.Plants[i].Uid = $"up-{ts}-{i}";
            for (int i = 0; i < clone.Geysers.Count; i++)
                clone.Geysers[i].InstanceId = $"ug-{ts}-{i}";

            Document.CustomModules.Insert(0, clone);
            Document.ActiveCustomModuleId = clone.Id;
            Save();
            return clone;
        }

        public bool DeleteActiveModule()
        {
            if (Document.CustomModules.Count <= 1)
                return false;

            var cur = ActiveModule;
            Document.CustomModules.Remove(cur);
            Document.ActiveCustomModuleId = Document.CustomModules[0].Id;
            Save();
            return true;
        }

        public void Save()
        {
            try
            {
                var dir = Path.GetDirectoryName(_storagePath);
                if (!string.IsNullOrEmpty(dir))
                    Directory.CreateDirectory(dir);
                ActiveModule.UpdatedAt = System.DateTime.UtcNow.ToString("o");
                var json = ExportToWebCompatibleJson();
                File.WriteAllText(_storagePath, json);
            }
            catch
            {
                // Non-fatal persistence failure
            }
        }

        public string ExportToWebCompatibleJson()
        {
            Document.Version = "ONI-U60-Planner-1.1";
            return JsonConvert.SerializeObject(Document, Formatting.Indented, new JsonSerializerSettings
            {
                NullValueHandling = NullValueHandling.Ignore
            });
        }

        /// <summary>
        /// Accepts either a full web SavedColonyState (ONI-U60-Planner-1.1) JSON or a single UserCustomModule JSON.
        /// </summary>
        public (bool Ok, string Message) ImportFromJson(string rawJson)
        {
            if (string.IsNullOrWhiteSpace(rawJson))
                return (false, "剪贴板为空，请先在网页端点击「导出 JSON」并复制。");

            try
            {
                var token = JToken.Parse(rawJson);
                if (token.Type != JTokenType.Object)
                    return (false, "JSON 顶层必须是对象。");

                var obj = (JObject)token;
                if (obj["customModules"] is JArray arr && arr.Count > 0)
                {
                    var imported = obj.ToObject<PlannerExchangeDocument>();
                    if (imported == null || imported.CustomModules == null || imported.CustomModules.Count == 0)
                        return (false, "未能解析出有效的 customModules。");

                    EnsureValid(imported);
                    Document = imported;
                    Save();
                    return (true, $"已成功导入 {imported.CustomModules.Count} 个自定义模块（兼容网页端配置）。");
                }

                // Single UserCustomModule object
                if (obj["buildings"] != null || obj["critters"] != null || obj["plants"] != null || obj["geysers"] != null)
                {
                    var single = obj.ToObject<UserCustomModule>();
                    if (single == null)
                        return (false, "单个模块解析失败。");
                    if (string.IsNullOrWhiteSpace(single.Id))
                        single.Id = $"umod-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}";
                    if (string.IsNullOrWhiteSpace(single.Name))
                        single.Name = "导入的模块";

                    Document.CustomModules.Insert(0, single);
                    Document.ActiveCustomModuleId = single.Id;
                    Save();
                    return (true, $"已导入单个模块「{single.Name}」。");
                }

                return (false, "未找到 customModules 或模块内容字段，请确认复制的是 ONI-U60-Planner JSON。");
            }
            catch (Exception ex)
            {
                return (false, $"JSON 解析失败：{ex.Message}");
            }
        }
    }
}

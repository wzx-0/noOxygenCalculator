using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;

namespace OniModulePlannerMod.Engine
{
    public class ExportGraphNode
    {
        public string Id { get; set; }
        public string Label { get; set; }
        public string Kind { get; set; } // material | building | critter | plant | geyser
    }

    public class ExportGraphEdge
    {
        public string Source { get; set; }
        public string Target { get; set; }
        public string Label { get; set; }
        public string Relation { get; set; } // produces | consumes | phase_change | grazes | mutates
    }

    public static class GraphExportEngine
    {
        private static string SafeId(string id)
        {
            var sb = new StringBuilder();
            foreach (char ch in id ?? "n")
                sb.Append(char.IsLetterOrDigit(ch) ? ch : '_');
            return sb.ToString();
        }

        private static string Esc(string s)
        {
            return (s ?? "").Replace("\"", "'").Replace("\r", " ").Replace("\n", " ");
        }

        public static string ExportMermaid(IEnumerable<ExportGraphNode> nodes, IEnumerable<ExportGraphEdge> edges)
        {
            var sb = new StringBuilder();
            sb.AppendLine("flowchart LR");
            foreach (var n in nodes)
            {
                string sid = SafeId(n.Id);
                string lbl = Esc(n.Label);
                if (n.Kind == "material") sb.AppendLine($"  {sid}([\"{lbl}\"])");
                else if (n.Kind == "geyser") sb.AppendLine($"  {sid}{{\"{lbl}\"}}");
                else sb.AppendLine($"  {sid}[\"{lbl}\"]");
            }
            foreach (var e in edges)
            {
                string arrow = (e.Relation == "phase_change" || e.Relation == "mutates") ? "-.->" : "-->";
                string lbl = Esc(e.Label);
                if (!string.IsNullOrEmpty(lbl))
                    sb.AppendLine($"  {SafeId(e.Source)} {arrow}|\"{lbl}\"| {SafeId(e.Target)}");
                else
                    sb.AppendLine($"  {SafeId(e.Source)} {arrow} {SafeId(e.Target)}");
            }
            return sb.ToString().TrimEnd();
        }

        public static string ExportDot(IEnumerable<ExportGraphNode> nodes, IEnumerable<ExportGraphEdge> edges)
        {
            var sb = new StringBuilder();
            sb.AppendLine("digraph ONI_ProductionGraph {");
            sb.AppendLine("  rankdir=LR;");
            sb.AppendLine("  node [fontname=\"Microsoft YaHei\"];");
            foreach (var n in nodes)
            {
                string shape = n.Kind == "material" ? "ellipse" : n.Kind == "geyser" ? "diamond" : "box";
                sb.AppendLine($"  \"{SafeId(n.Id)}\" [label=\"{Esc(n.Label)}\", shape={shape}];");
            }
            foreach (var e in edges)
            {
                string style = (e.Relation == "phase_change" || e.Relation == "mutates") ? ", style=dashed" : "";
                sb.AppendLine($"  \"{SafeId(e.Source)}\" -> \"{SafeId(e.Target)}\" [label=\"{Esc(e.Label)}\"{style}];");
            }
            sb.AppendLine("}");
            return sb.ToString().TrimEnd();
        }
    }
}

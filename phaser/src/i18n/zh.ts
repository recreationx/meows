// Chinese text.
import type { Strings } from "./index";
import type { Unit } from "../logic/game";

const colors = ["紫色", "黄色", "棕色", "浅绿色", "深绿色", "红色", "橙色", "天蓝色", "浅蓝色", "灰色", "粉色", "洋红色"];
const list = (a: (string | number)[]) => a.length < 2 ? String(a[0]) : a.slice(0, -1).join("、") + "和" + a[a.length - 1];
const unit = (u: Unit) => u.type === "region" ? `${colors[u.k]}区域` : u.type === "row" ? `第 ${u.k + 1} 行` : `第 ${u.k + 1} 列`;
const cell = (i: number, n: number) => `第 ${Math.floor(i / n) + 1} 行第 ${i % n + 1} 列`;
const lines = (dim: 0 | 1, ls: number[]) => `第 ${list(ls)} ${dim === 0 ? "行" : "列"}`;

export const zh: Strings = {
  logo: ["彩", "虹", "喵"],
  langBtn: "EN",
  startPlay: "🐾 游玩", startEdit: "🎨 自定义",
  playBoard: "▶ 试玩", paint: "🎨 给区域上色", newBtn: "🎲 新关卡", dots: "辅助点", music: "🎵 音乐", sounds: "🔊 音效", reveal: "👀 揭秘", hint: "🐾 提示",
  brush: "🖌️ 画笔", fill: "🪣 填充", solve: "✨ 求解", close: "关闭", next: "🎲 下一关",
  colors,
  generating: "生成中…",
  boardReset: "已重来。",
  revealed: "这是答案。按重来或新关卡再玩一次。",
  multi: "注意：这个棋盘不止一个解。",
  unplayable: "这个棋盘无解，没法玩。",
  noSolution: "这个棋盘无解。",
  newGrid: "新棋盘已生成。按求解，或按试玩。",
  solvedPlay: (t, h) => `用时 ${t} 完成${h ? `，用了 ${h} 次提示` : "，没用提示"}！🐾`,
  unpainted: u => `还有 ${u} 个格子没上色。`,
  missing: (n, m) => `${n}×${n} 的棋盘需要 ${n} 个区域。还缺：${list(m.map(k => colors[k]))}。`,
  solvedEdit: (ms, uniq) => `求解用时${ms < 1 ? "不到 1" : " " + ms.toFixed(0)} 毫秒。${uniq ? "答案唯一。" : "注意：这个棋盘不止一个解。"}`,
  winTitles: ["喵～不错！", "喵呜，真棒！", "完美喵！"],
  winTime: (t, n) => `⏱ ${n}×${n} 用时 ${t}`,
  winHints: h => h ? `🐾 用了 ${h} 次提示` : "💪 没用提示！",
  wrongLock: l => `这只猫咪不能放在这里。−1 ❤️（还剩 ${l} 条命）`,
  lost: "生命用完了。再试一次，或者换个新关卡。",
  lostTitle: "生命用完啦！", lostBody: "每只猫咪都必须放对哦。\n确定了再双击！", retry: "↺ 再试一次",
  apply: { queen: () => "放下猫咪", x: c => c > 1 ? `把这 ${c} 格标上 ✕` : "标上 ✕", remove: () => "移除猫咪", unx: () => "清除 ✕" },

  hintText(h, n) {
    switch (h.kind) {
      case "conflict": {
        const w = h.why;
        const why = w.type === "diag" ? "斜着挨在一起" : w.type === "region" ? `都在${colors[w.k]}区域`
          : `都在第 ${w.k + 1} ${w.type === "row" ? "行" : "列"}`;
        return { title: "两只猫咪打架啦！",
          body: `高亮的两只猫咪${why}。每一行、每一列、每个区域都只能有一只猫咪，而且猫咪之间不能相邻。请移除其中一个。` };
      }
      case "wrongQueen": return { title: "这只猫咪放错了",
        body: `它暂时没有违反规则，但如果在${cell(h.cell, n)}放猫咪，剩下的行、列和区域就无法全部填满。它不在答案里。` };
      case "wrongX": return { title: "这个 ✕ 标在了猫咪的位置上",
        body: `答案需要在${cell(h.cell, n)}放一只猫咪，但这里被标了 ✕。清除它，免得把正确位置排除掉。` };
      case "single": {
        const u = unit(h.unit);
        return { title: `${u}只剩一个位置`,
          body: `${u}里的其他格子要么标了 ✕，要么被你已经放下的猫咪挡住了（小圆点）。${u}还需要一只猫咪，所以它只能放在高亮的格子里。` };
      }
      case "regLines": {
        const word = h.dim === 0 ? "行" : "列", ls = lines(h.dim, h.lines), names = list(h.regs.map(k => colors[k]));
        return { title: `${names}区域只能放在${ls}`,
          body: h.k === 1
            ? `${names}区域里还能放猫咪的格子全都在${ls}（虚线框）。所以不管${names}的猫咪最后放在哪里，它都会是${ls}唯一的猫咪。因此${ls}的其他格子都不能放猫咪。`
            : `${names}区域里还能放猫咪的格子全都在${ls}（虚线框）。这 ${h.k} 个区域需要 ${h.k} 只猫咪，却被挤在这 ${h.k} ${word}里，而这几${word}一共只能放 ${h.k} 只猫咪。所以这几${word}的猫咪都被这些区域用掉了，其他区域不能再在这里放猫咪。` };
      }
      case "lineRegs": {
        const word = h.dim === 0 ? "行" : "列", ls = lines(h.dim, h.lines), names = list(h.regs.map(k => colors[k]));
        return { title: `${ls}只能在${names}区域放猫咪`,
          body: h.k === 1
            ? `${ls}里还能放猫咪的格子都在${names}区域内（虚线框）。${ls}需要一只猫咪，所以它就是${names}区域的猫咪。每个区域只能有一只猫咪，所以${names}区域的其他格子都不能放猫咪。`
            : `${ls}里所有还能放猫咪的格子都在${names}区域内（虚线框）。这 ${h.k} ${word}需要 ${h.k} 只猫咪，只能由这 ${h.k} 个区域各出一个。所以这些区域的猫咪都会用在${ls}，这些区域的其他格子都不能放猫咪。` };
      }
      case "block": {
        const u = unit(h.unit);
        return { title: `在这里放猫咪会堵死${u}`,
          body: `${u}只能在虚线格子中的某一格放猫咪。如果在高亮的格子放猫咪，会把它们全部挡住（同一行、同一列、同一区域，或相邻），让${u}无处可放。所以这个格子不能放猫咪。` };
      }
      case "chain": {
        let body = "假设在高亮的格子放一只猫咪。";
        h.steps.forEach((s, i) => {
          body += i ? `接着${unit(s)}只剩${cell(s.cell, n)}一个位置，也必须放猫咪。`
                    : `那么${unit(s)}只剩${cell(s.cell, n)}一个位置，必须放猫咪。`;
        });
        body += h.steps.length ? `之后${unit(h.dead)}就完全没有位置了。` : `那么${unit(h.dead)}就完全没有位置了。`;
        body += "这不可能，所以这个格子不能放猫咪。";
        return { title: "在这里放猫咪会走进死路", body };
      }
      case "free": return { title: "这里没有简单的推理",
        body: "从当前局面看，基础技巧找不到能推出的步骤。答案在高亮的格子里有一只猫咪，送你这一步。" };
    }
  },
};

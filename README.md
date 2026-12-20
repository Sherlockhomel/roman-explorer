# Roman Observation Explorer

[打开 GitHub Pages 镜像](https://sherlockhomel.github.io/roman-explorer/) · [原站](https://roman-observation-explorer.docilecanal3.chatgpt.site/) · [同步与发布状态](https://github.com/Sherlockhomel/roman-explorer/actions/workflows/pages.yml)

本项目是 Roman 广域成像仪 WFI 公开观测目录的中文只读镜像。访问者可以在全天图上查询坐标、查看单次曝光的探测器足迹，按 PID、目标、滤镜、导星模式与日期筛选，导出 CSV，查看每日变化和曝光趋势。

[项目检索](https://sherlockhomel.github.io/roman-explorer/#/search) · [PID 1088](https://sherlockhomel.github.io/roman-explorer/#/pid/1088) · [更新日志](https://sherlockhomel.github.io/roman-explorer/#/log) · [曝光统计](https://sherlockhomel.github.io/roman-explorer/#/stats)

## 数据与统计

- 原站每天北京时间 07:00（东京 08:00）开始检查 [MAST WFI](https://mast.stsci.edu/search/ui/#/roman_wfi) 公开记录，统计成像、光谱和定标数据。网站发现时间可能晚于数据公开时间。
- 同一 Visit 与曝光号的多块芯片只计一次曝光。天空面积仅统计对天足迹的球面并集。足迹重合无法保证目标存在可用的一维光谱。
- 首条历史差异跨越 2026-12-13 至 2026-12-16。导星模式主要取自归档计划，另附 PID 1088 的 WFI01 文件头核验记录。产品重处理仅报告归档版本或 CRDS 变化可确认的部分。
- 观测时间为 UTC，日志日期为 JST。站点与 GitHub Pages 无需登录。字体、页面、目录、图表、检索、日志与足迹全部由本镜像提供。原始科学文件及官方文档需另行访问 STScI。
- [Roman API](https://outerspace.stsci.edu/spaces/Roman/pages/473858402/APIs) · [项目资料](https://www.stsci.edu/roman-program-info/search/) · [数据产品](https://roman-docs.stsci.edu/data-handbook/wfi-data-levels-and-products) · [Inter 字体许可](site/fonts/Inter-LICENSE.txt)

## 自动同步

原站每天北京时间 07:00 首次采集，10:00、14:00 和 19:00 各补查一次。当日尚无成功快照时才会重新向 MAST 采集，最多有三次定时补采机会。每轮使用新的临时目录并重新做完整性校验。已成功的日期只核对 GitHub 通知，漏发则补发。若所有采集都失败，站点继续显示上一份完整快照和失败日志。\n\n原站每日采集成功后，云端任务核对公开快照，并通过 GitHub 连接更新 `sync/request.json`。文件只保存公开日期 `day` 和快照标识 `id`，相同版本无需再次提交。这个提交触发 GitHub Actions 检查。构建始终向原站读取真实快照，不从通知文件读取数据地址或执行命令。通知失败不影响原站。

GitHub 另外保留北京时间 08:15、10:15、14:15 三次定时检查。运行标题中的时刻表示计划时间，实际创建时间请查看 Actions 记录。GitHub 调度可能延迟或漏触发。原站通知和定时检查共用同一套校验与去重逻辑。如果版本一致，构建成功后跳过部署和摘要写入。可在 Actions 选择 **Sync Roman WFI and publish Pages → Run workflow** 手动触发，勾选 force 强制重发。

构建只读取公开接口，用 SHA-256 校验目录、每个探测器分片和历次日志，再核对 Visit、曝光键、覆盖面积和探测器编号。工作流只发布通过校验的静态目录。源数据发生切换、缺页或校验失败时不发布，原有成功版本仍可访问。成功后维护 `status/` 下按东京日期分组的统计摘要。整份数据通过 Pages 部署包发布，不写入 Git 历史。

## 本地预览

Python 3.10+，仅使用标准库。首次构建需联网读取公开数据。

```sh
python3 tools/sync.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory _site
```

浏览器打开 `http://127.0.0.1:8000/`。静态站点支持项目子路径。修改前端后向 main 提交更改可触发部署。Pages 的发布来源应选择 GitHub Actions。

import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "迁移和移交",
  intro: "将这个工作区迁移到另一个 Novogent，或移交给其他人。",
  settings: {
    title: "工作区设置",
    explain:
      "授权范围、目标和项目、每个 Bot 的汇报对象和负责事项，以及预算，都在一个文件里。在另一个 Novogent 导入后，这些会记为其所有者的更改，逐项列入变更记录，都可以撤销。成员、职位和历史记录留在这里。",
    export: "导出设置",
    exporting: "正在导出…",
    exportFailed: "设置导出失败，请重试。",
    import: "导入设置",
    importing: "正在导入…",
    ownerOnly: "只有所有者可以导入设置。",
    notSettings: "这不是 Novogent 设置文件。",
    tooLong: "文件中的授权范围太长，放不进 Bot 的指令。",
    unreachable: "暂时无法读取 Bot，因此没有导入任何内容。请稍后重试。",
    importFailed: "设置导入失败，请重试。",
    done: "已导入设置。",
    broughtIn: "已导入：{{list}}。",
    nothing: "这个工作区已有这些设置。",
    match:
      "目前还没有任何更改。请为文件中的每个 Bot 各选一个这里的 Bot，不能重复。ID 相同的 Bot 会直接采用文件中的设置。",
    choose: "选择 Bot",
    notEnough:
      "可用的 Bot 不够。请连接它们所在的电脑，或导入缺少的 Bot 文件，然后重新选择设置文件。",
    cycle: "这样的汇报关系会形成循环。请检查所选的 Bot 和组织架构。",
    summary: {
      policy: "授权范围",
      goals_other: "{{count}} 个目标",
      projects_other: "{{count}} 个项目",
      bots_other: "{{count}} 个 Bot 的汇报对象和负责事项",
      budgets_other: "{{count}} 项预算",
    },
  },
  bots: {
    title: "Bot",
    explain:
      "每个 Bot 单独导出为一个文件，包含指令、记忆、技能和定时任务。密钥和登录信息留在这里。",
    export: "导出",
    exportFailed: "{{name}} 导出失败，请重试。",
    import: "导入 Bot 文件",
  },
  owner: {
    title: "所有者",
    you: "你是这里的所有者：可以邀请成员、更改授权范围和预算，并回答 Bot 向所有者提出的问题。",
    member: "所有者可以邀请成员、更改授权范围和预算，并回答 Bot 向所有者提出的问题。",
    unknown: "暂时无法读取所有者。",
    nobody: "请先邀请成员：只有拥有账号的人才能成为所有者。",
    switch: "{{name}} 是所有者",
    last: "至少要有一位所有者。",
    made: "{{name}} 现在是所有者。",
    removed: "{{name}} 现在是普通成员。",
    failed: "更改失败，请重试。",
  },
  webhooks: {
    title: "需要更换密钥的 Webhook",
    explain:
      "有人已不再是所有者，但仍知道这些 Webhook 的密钥，还能启动定时任务。请逐个打开，生成新密钥，并粘贴到调用它的服务中。",
    unknown: "暂时无法检查哪些 Webhook 需要新密钥。",
  },
};

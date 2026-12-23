import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "跳过",
  welcome: {
    title: "认识 Novogent",
    body: "Bot 就在你自己的电脑上，替你做事。",
    start: "开始使用",
  },
  look: {
    title: "调成你喜欢的样子",
    body: "选择语言和外观，之后随时可以在“设置”中更改。",
    detected: "已根据这台设备的语言选择。",
    fallback: "Novogent 还不支持这台设备的语言，因此先使用英语。",
    continue: "继续",
  },
  ready: {
    title: "正在准备",
    body: "Novogent 正在连接 Hermes。",
    slow: "还在进行中。首次启动可能需要一两分钟。",
    failedTitle: "无法连接到 Hermes",
    failedBody: "Novogent 服务器无法连接到 Hermes，请确认 Hermes 正在运行，然后重试。",
    retry: "重试",
    later: "暂时跳过",
  },
  connect: {
    title: "连接模型",
    body: "Bot 需要模型才能思考。之后随时可以在“设置”中更改。",
    checking: "正在确认 Hermes 能否使用…",
    unusable:
      "{{name}} 已连接，但 Hermes 暂时无法使用。请换一种方式，或先跳过，之后在“设置”中处理。",
    unusableUnnamed:
      "服务已连接，但 Hermes 暂时无法使用。请换一种方式，或先跳过，之后在“设置”中处理。",
    unreachable: "无法连接到 Hermes 来检查模型，请确认它正在运行，然后重试。",
    localUnsupported: "这个 Hermes 无法在这台服务器上运行模型，请换一种方式。",
    localEmpty: "Hermes 没有适合这台服务器的模型，请换一种方式。",
    localStarting: "正在开始下载…",
  },
  name: {
    title: "给你的 Bot 起个什么名字？",
    body: "你会最先和这个 Bot 聊天。名字之后随时可以更改。",
  },
  purpose: {
    title: "你想用 Novogent 做什么？",
    body: "你的选择会影响菜单，以及你和 Bot 的第一次聊天。所有功能都可以使用。",
    personal: {
      title: "个人助理",
      body: "安排每天的计划，记好各种琐事。",
    },
    study: {
      title: "学习和研究",
      body: "整理阅读资料，记录学习进展。",
    },
    freelance: {
      title: "自由职业和项目",
      body: "管理客户的工作和截止日期。",
    },
    company: {
      title: "公司和团队",
      body: "把工作分配给团队和 Bot。",
    },
    custom: {
      title: "其他用途",
      body: "把我的想法告诉 Bot。",
    },
  },
  done: {
    title: "{{name}} 已就绪",
    body: "告诉 Bot，你想先让它帮什么忙。",
    meet: "认识 {{name}}",
    needsModel: "请在“设置”中连接模型，Bot 才能回复你。",
    start: "开始聊天",
    lookFailed: "主 Bot 的名字和形象设置失败，可以在它的页面上更改。",
    setupFailed: "{{name}} 没能开始对话。请重试，或跳过并直接打开聊天。",
  },
  arrived: {
    title_other: "你的 Bot 来了",
    withChats: "{{who}} 带着所有聊天过来了。",
    ready_other: "{{who}} 已准备好和你聊天。",
    more_other: "另外 {{count}} 个 Bot",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_other: "{{count}} 个 Bot",
    chats_other: "{{count}} 个聊天",
    chatsCapped: "100+ 个聊天",
    openChat: "开始聊天",
    openRoster: "查看 Bot",
  },
  waiting: {
    title: "工作区还在设置中",
    body: "安装 Novogent 的人还没有完成设置。完成后，这个页面会自动继续。",
    model: "还差一步：为 Bot 连接用来思考的模型。",
    bot: "主 Bot 还在准备中。",
    lookAround: "先四处看看",
  },
};

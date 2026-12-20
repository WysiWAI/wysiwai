// Input may be in either language regardless of the editor's display locale.
export const clauses=/[，,。；;！!？?\n]|然后|顺便|并且|\band\b/iu
export const noChange=[
  /^(?:先)?(?:不用|不要|别)(?:改动?|修改|动)(?:了|页面)?$/u,
  /^(?:no (?:changes|edits)|(?:do not|don['’]t) (?:change|edit) anything)\.?$/iu
]
export const onlyExplain=/只(?:问|解释|回答|分析|说原因)|\b(?:only|just) (?:explain|answer|analyse|analyze)\b/iu
export const question=/为什么|为何|为啥|怎么回事|什么原因|是什么|是多少|怎么样|怎么看|如何|怎么改|\b(?:why|what|where|which|how|explain|describe)\b/iu
export const editRequest=[
  /^(?:请|麻烦)?(?:帮我|再)?(?:把|将|改|换|调|移|加大|增大|减小|缩小|放大|删|设为|优化)/u,
  /^(?:please |can you |could you )?(?:make|change|set|move|replace|increase|reduce|update|fix|adjust)\b/iu
]
export const completed=[
  /^(?:我|wowo)?(?:已经?|帮你|为你|替你|刚刚?).{0,26}(?:调[好整得成了为]|改[好成为了]|修改|换成|更新|应用|保存|写回|完成)/iu,
  /^(?:done\b|(?:i|we)(?:['’]ve| have)? (?:already )?(?:changed|adjusted|updated|applied|saved|modified|made|set)\b)/iu
]
const zh={
  example:'深一点的颜色能让文字更清晰。',
  noSuggestion:'这次没有提交建议。',
  preview:'请先预览这项建议，再决定是否接受。'
}
const en={
  example:'The darker tone would improve contrast.',
  noSuggestion:'No suggestion was queued.',
  preview:'Preview this suggestion before accepting it.'
}
export const words=lang=>lang==='zh'?zh:en

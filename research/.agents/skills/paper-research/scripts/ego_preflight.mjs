// Run via Ego Card in a task space already controlled by this task.
// Supply page and plan from the current execution. No upload or payment.
async function inspectDetectionPage(page, plan) {
  const origin = new URL(plan.entry).origin
  if (!plan.entry.startsWith('https://') || !Number.isFinite(plan.limit) || plan.limit<=0 || plan.limit>100) throw Error('请核对网址和比例上限')
  const state = await page.evaluate(() => {
    const visible = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'
    const lines = document.body.innerText.split('\n').map(s=>s.trim()).filter(s=>s.length<72)
    return {
      origin:location.origin,
      loginHint:lines.some(s=>/扫码登录|扫码，立即登录|微信登录|请先登录|扫描二维码登录/.test(s)),
      feeHints:lines.filter(s=>/免费|余额不足|应付|剩余次数|剩余\d+次|元\/|每千字/.test(s)&&!/@|https?:|\d{7}/.test(s)).slice(0,8),
      inputs:document.querySelectorAll('input[type=file]').length,
      hasTextArea:[...document.querySelectorAll('textarea')].some(visible),
      hasCaptcha:lines.some(s=>/滑动验证|安全验证|请输入验证码/.test(s))
    }
  })
  if (state.origin!==origin) return {stop:'入口发生跳转，需重新核对域名'}
  const stop = state.loginHint || state.hasCaptcha ? '如需登录或安全验证，交还用户处理' : '核对实际订单、账号、授权和指标后再继续'
  return {...state,stop,platform:plan.platform,reportType:plan.reportType,limit:plan.limit}
}

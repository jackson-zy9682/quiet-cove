import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import StudyRoomPage from '../src/pages/StudyRoomPage.vue'

describe('static study room', () => {
  it('identifies the preview and shows both characters without business controls', () => {
    const page = mount(StudyRoomPage)
    expect(page.text()).toContain('静态预览')
    expect(page.text()).toContain('专注计时、记录和 AI 反馈尚未开放')
    expect(page.text()).toContain('自习搭子')
    expect(page.findAll('.character')).toHaveLength(2)
    expect(page.findAll('button')).toHaveLength(0)
  })
})

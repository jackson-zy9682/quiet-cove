import 'reflect-metadata'
import { Test } from '@nestjs/testing'
import { describe, expect, it } from 'vitest'
import { AppModule } from '../src/app.module'

describe('application initialization', () => {
  it('compiles the empty application module without external services', async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile()
    expect(module.get(AppModule)).toBeInstanceOf(AppModule)
    await module.close()
  })
})

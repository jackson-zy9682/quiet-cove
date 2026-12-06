# Tasks: AI 虚拟自习室首版

**输入**: [spec.md](spec.md)、[plan.md](plan.md)、[data-model.md](data-model.md)、[API 契约](contracts/api.md)、[research.md](research.md)

**格式**: `[P]` 表示在所列前置任务完成后，可与同批其他 `[P]` 任务并行；用户故事任务带 `[USn]`。所有路径相对于项目根目录。

## 当前执行门禁

不得开始任何实现，直至用户后续单独批准；幂等、清理、离线过期和告警相关工作在各自方案确认前阻断。本次仅调整设计文档，不执行测试。原有安全、迁移、供应、素材、告警及其他全部上线前置条件继续有效。

客户端密码学安全 UUIDv4 键及服务端版本化 SHA-256 指纹已确认；sessionId/recordId UUIDv4、Unicode trim/NFC/码点计数及持久化、PostgreSQL NUL 处置均为待确认候选。严格 JSON 仅分别适用于 START/END 和内部快照，不影响认证；原始词法与重复键检测待技术确认。候选向量哈希已独立核对，实施测试未运行；内部积分键不变。期限及窗口起点未确认。告警模型与任务归属待确认。

## Phase 1: 初始化

- [ ] T001 [P] 初始化 `frontend/package.json`、`frontend/tsconfig.json` 和 `frontend/vite.config.ts`：Vue 3、TypeScript strict、Vite、Pinia、Vue Router 可安装并启动，配置同源 API 代理。
- [ ] T002 [P] 初始化 `backend/package.json`、`backend/tsconfig.json` 和 `backend/src/main.ts`：NestJS、TypeScript strict、Prisma 可安装并启动，配置测试脚本。
- [ ] T003 创建 `backend/prisma/schema.prisma` 和 `backend/src/prisma/prisma.service.ts`：连接配置由服务端环境提供，迁移及测试数据库可独立运行。

## Phase 2: 基础设施

- [ ] T004 在 `backend/prisma/schema.prisma` 和 `backend/prisma/migrations/` 实现用户和密码重置模型；遵循 [data-model.md](data-model.md) 的 `User.id`、`User.email`、`User.passwordHash`、`User.createdAt`、`User.pointsBalance`、`PasswordReset.tokenHash`、`PasswordReset.expiresAt`、`PasswordReset.usedAt`，邮箱唯一、余额非负、令牌不存明文。
- [ ] T005 [P] 在 `backend/test/auth-isolation.spec.ts` 编写真实 PostgreSQL 测试：注册、登录、密码重置、未认证及跨用户读取和修改均符合契约；先运行并确认测试能发现缺失实现。
- [ ] T006 在 `backend/src/auth/` 和 `backend/src/users/` 实现注册、登录、登出、邮箱密码重置与当前用户接口：使用 Argon2id、一次性令牌、统一重置响应、限流、安全 cookie 和 CSRF 防护；邮件供应方通过配置接入，不将密钥交付前端。
- [ ] T007 [P] 在 `frontend/src/services/http.ts`、`frontend/src/stores/auth.ts` 实现同源认证请求与身份状态：请求携带会话和 CSRF 信息，未登录访问受保护流程时返回登录界面。
- [ ] T008 在 `frontend/src/pages/LoginPage.vue`、`frontend/src/router/index.ts` 实现注册、登录、重置密码入口及受保护路由：注册后可登录，未登录不能开始专注；与 T006、T007 集成。

## Phase 3: 用户故事 1 — 在陪伴中完成专注（P1）

**目标**：实现登录用户可运行的场景、服务端计时、记录、积分、AI 反馈与失败降级。

**独立验证**：登录后开始并完成或提前结束会话，验证时间、记录、积分、角色、反馈；关闭页面、断网、重复请求与 AI 失败均按规格处理。

### 测试

- [ ] T009 [P] [US1] 在 `backend/test/focus-lifecycle.spec.ts` 编写真实数据库测试：覆盖锁后采样早于、等于和晚于截止，锁等待跨越截止，采样在截止前但提交晚于截止，到期与结束竞争、并发开始及服务器权威时间；测试先于对应实现执行并确认失败。
- [ ] T010 [P] [US1] 在 `backend/test/points-idempotency.spec.ts` 编写真实数据库测试：验证用户、操作、键作用域与不可变 v1 快照 `recordId`、`ruleVersion`、服务端 `actualSeconds`、`points` 四项指纹；同键同请求返回原结果或从持久化 PENDING 推导处理中，任一项变化冲突。覆盖不足一分钟、提前结束、并发、失败自动重试、快照不可变、余额一致、事务回滚、提交后响应丢失和重启恢复，不重复加分。测试先于实现执行并确认失败；另覆盖连续 PENDING 超过 10 分钟告警、按记录去重或限频、离开 PENDING 恢复及再次进入的告警，并验证告警失败或人工介入不改变自动重试间隔、不停止重试。
- [ ] T011 [P] [US1] 在 `frontend/tests/focus-timer.spec.ts` 编写计时与离线同步测试：覆盖刷新、重连、待同步状态及到期后服务端结果覆盖本地展示。
- [ ] T012 [P] [US1] 在 `backend/test/ai-fallback.spec.ts` 编写 AI 失败、超时和恢复测试：计时、记录及积分不依赖真实 AI 服务。

### 实现

- [ ] T013 [US1] 在 `backend/prisma/schema.prisma` 和 `backend/prisma/migrations/` 添加任务、会话、记录、积分和反馈模型；分别引用 [data-model.md](data-model.md) 的 `Task.title`、`Task.createdAt`、`FocusSession.durationSeconds`、`FocusSession.state`、`FocusSession.startedAt`、`FocusSession.endsAt`、`FocusSession.endedAt`、`FocusSession.saveState`、`FocusSession.retryDisposition`、`FocusSession.saveFailureCode`、`FocusRecord.sessionId`、`FocusRecord.taskTitle`、`FocusRecord.plannedSeconds`、`FocusRecord.actualSeconds`、`FocusRecord.status`、`FocusRecord.createdAt`、`PointsSettlement.recordId`、`PointsSettlement.internalKey`、`PointsSettlement.points`、`PointsSettlement.state`、`PointsSettlement.createdAt`、`AiFeedback.recordId`、`AiFeedback.status`、`AiFeedback.text`、`AiFeedback.updatedAt`、`AiFeedback.leaseOwner`、`AiFeedback.leaseExpiresAt`、`AiFeedback.leaseGeneration`；建立唯一约束和每用户单个 ACTIVE 的部分唯一索引。迁移同时显式创建 `IdempotencyRecord.userId`、`IdempotencyRecord.operation`、`IdempotencyRecord.key`、`IdempotencyRecord.requestHash`、`IdempotencyRecord.state`、`IdempotencyRecord.result` 和三字段唯一约束；增加 `FocusSession.saveLeaseOwner`、`FocusSession.saveLeaseExpiresAt`、`FocusSession.saveGeneration`，`PointsSettlement.ruleVersion`、`PointsSettlement.actualSeconds`，`AiFeedback.claimCount`、`AiFeedback.failureCount`，含非负约束、初始值及必要索引；按既有数据制定安全迁移和校验。
- [ ] T014 [US1] 在 `backend/src/focus/focus.service.ts`、`backend/src/tasks/` 实现开始、恢复和用户结束流程编排：按 [data-model.md](data-model.md) 的 `Task.title`、`FocusSession.durationSeconds`、`FocusSession.state`、`FocusSession.startedAt`、`FocusSession.endsAt`、`FocusSession.endedAt`、`FocusRecord.taskTitle`、`FocusRecord.plannedSeconds`、`FocusRecord.actualSeconds`、`FocusRecord.status` 校验与流转；通过 T031 行锁和 T032 保存事务接口完成裁决与记录生成，按认证身份过滤。
- [ ] T015 [US1] 在 `backend/src/focus/focus.controller.ts` 和 `backend/src/focus/focus.module.ts` 实现会话创建、当前会话、详情和结束接口及保存状态查询；依据 [data-model.md](data-model.md) 的 `IdempotencyRecord.userId`、`IdempotencyRecord.operation`、`IdempotencyRecord.key`、`IdempotencyRecord.requestHash`、`IdempotencyRecord.state`、`IdempotencyRecord.result`，同用户同操作同键同请求返回原结果或处理中，不同请求冲突；认证接口不复用该语义。
- [ ] T016 [US1] 在 `backend/src/focus/focus-worker.ts` 实现到期扫描和恢复：调用 T031 同一会话锁和 T032 保存事务接口；依据 [data-model.md](data-model.md) 的 `FocusSession.saveState`、`FocusSession.retryDisposition` 恢复记录保存，保证唯一记录与待结算状态，重启可补处理。
- [ ] T017 [US1] 在 `backend/src/points/points.service.ts` 和 `backend/src/points/points-worker.ts` 实现结算与失败重试：依据 [data-model.md](data-model.md) 的 `PointsSettlement.recordId`、`PointsSettlement.internalKey`、`PointsSettlement.points`、`PointsSettlement.state`、`PointsSettlement.createdAt`、`User.pointsBalance`、`IdempotencyRecord.userId`、`IdempotencyRecord.operation`、`IdempotencyRecord.key`、`IdempotencyRecord.requestHash` 及 [API 契约](contracts/api.md)，按用户、操作、键限定作用域，版本化请求指纹包含不可变快照的 `recordId`、`ruleVersion=v1`、服务端 `actualSeconds`、`points`；同键同请求返回原结果或处理中，同键不同请求冲突，流水及余额事务一致，并发或恢复重试不得重复加分。失败显示待结算；保存事务创建并持久化 `PointsSettlement.internalKey`，由服务端按 `focus-reward:<FocusRecord.id>` 派生且重试复用；幂等结果、流水、余额与完成状态同事务提交。PENDING 意图是处理中唯一事实源，内部按键查询映射为处理中；结算事务创建或读取通用幂等记录，完成结果含 recordId、ruleVersion、actualSeconds、points、state=SETTLED、balanceAfter，崩溃按原键及快照重试并返回原结果；外部通用幂等查询仅限用户开始/结束。失败保持 PENDING 并于服务恢复后自动重试；告警或人工介入不得停止自动重试，连续 PENDING 超过 10 分钟按记录去重或限频告警，离开 PENDING 时恢复告警；渠道待确认且为上线前置，告警不改变自动重试间隔；内部到期任务不创建客户端请求幂等记录。
- [ ] T018 [P] [US1] 在 `backend/src/ai/ai.service.ts` 和 `backend/src/ai/ai-worker.ts` 实现服务端 AI 调用、超时、有限重试、熔断和反馈持久化：依据 [data-model.md](data-model.md) 的 `AiFeedback.recordId`、`AiFeedback.status`、`AiFeedback.text`、`AiFeedback.updatedAt`、`AiFeedback.leaseOwner`、`AiFeedback.leaseExpiresAt`、`AiFeedback.leaseGeneration`，可重试的暂时失败显示“反馈暂不可用，系统将重试”，终态显示“反馈不可用”，不回滚记录或积分；供应商凭据仅保存在服务端。
- [ ] T019 [P] [US1] 在 `frontend/src/components/StudyRoom.vue`、`frontend/src/components/StudyCharacters.vue` 实现移动端 2D 自习室和学习状态：展示用户及一位 AI 搭子，动画禁用时核心控件可用；素材按项目方确认稿接入。
- [ ] T020 [P] [US1] 在 `frontend/src/services/timer.ts`、`frontend/src/services/pending-end.ts` 和 `frontend/src/platform/` 实现倒计时与待同步请求：核心逻辑只依赖存储接口，浏览器 API 限定在平台适配器；离线结束本地持久化后显示待同步及丢失风险，重连先查询并以原键重试，不把客户端时间作为结算依据。
- [ ] T021 [US1] 在 `frontend/src/stores/focus.ts`、`frontend/src/pages/StudyRoomPage.vue` 集成任务输入、开始、结束、恢复、结果、AI 降级与当前积分：区分本地待同步、服务端保存待处理、保存成功、已知失败及结果未知；数据库不可用不得承诺持久化，未本地保存且确认未接受时提供当前页面重试；1–200 字符及 1–120 整分钟输入有效，结果以服务端为准；依赖 T015–T020。
- [ ] T022 [US1] 在 `backend/test/focus-recovery.spec.ts` 验证事务回滚、提交失败、提交前进程崩溃、提交成功但响应丢失、原幂等键查询及重试；处理器重启后恢复记录保存和积分结算，重复并发操作仅产生一次结果；运行 T005、T009–T012 验证通过。

- [ ] T031 [US1] 在 `backend/src/focus/`、`backend/src/prisma/` 专门数据访问层实现同一 Prisma 事务连接上的参数化行锁及锁后 `clock_timestamp()`；常规归属查询使用 Prisma `where`，用户锁语句同时限定资源 ID 和服务端认证用户 ID，不拼接输入。内部到期处理器独立授权且不可外部调用；结束和到期使用同一会话锁，不覆盖终态，处理器锁后未到期不终结。以真实 PostgreSQL 测试跨用户锁、内部权限隔离、竞争、等待跨截止及提交跨截止。
- [ ] T032 [US1] 在 `backend/src/focus/` 和迁移中实现两阶段持久化：裁决事务提交终态和 PENDING，用户结束请求同时提交其幂等记录；内部到期不创建客户端幂等记录，以会话 ID、锁和状态约束去重。后续独立事务原子提交唯一记录、SAVED、积分 PENDING 和 AI PENDING；依据 [data-model.md](data-model.md) 的 `FocusSession.retryDisposition`、`FocusSession.saveFailureCode` 安全持久化分类并在恢复后清空，不向客户端返回异常、堆栈或敏感信息；失败状态无法写入时保留 PENDING 并恢复。保存尝试以持久化代次、租约和 CAS 原子领取，成功和失败写入均在同一数据库事务锁 FocusSession 状态行后采样数据库墙钟，校验所有者、代次、状态及有效期并写入；采样有效且提交成功即使提交跨截止仍有效，领取者锁同行后重新校验；FAILED 仅非 SAVED 可写，迟到失败不得覆盖成功或新代次，租约过期可重新领取。
- [ ] T033 [US1] 在 `backend/src/focus/` 和幂等数据访问中实现用户、操作、键唯一作用域及版本化规范化请求指纹，包含目标资源；提供按原键查询，未找到不视为未提交，以原键重试及唯一约束、事务协调并发。
- [ ] T034 [US1] 在 `backend/test/focus-recovery.spec.ts` 和 `frontend/tests/focus-timer.spec.ts` 测试裁决提交后保存前崩溃、保存事务回滚及提交后崩溃、两类 FAILED 提示、SAVED 不代表结算/反馈完成、本地失败和查询不可用、未找到与未提交事务并发、超时和断连；均以原操作、原请求、原键重试。测试单次拒绝与其他尝试已接受的竞态，首版不实现额外拒绝协调，仅明确契约且有验证证据证明整个逻辑请求未接受且本地未保存时显示未保存。以真实 PostgreSQL 测试领取与结果写入竞争、锁等待跨租约截止、采样有效但提交跨截止、回滚及崩溃、租约过期后新代次成功与旧代次迟到失败交错，确保不得覆盖 SAVED 或新代次；测试本地待同步不表示已接受或提前结束、重连后尽快重试、存储清理和设备丢失风险提示及丢失后的行为。
- [ ] T035 [US1] 在 `backend/src/ai/` 和 `backend/test/ai-fallback.spec.ts` 实现并测试 [data-model.md](data-model.md) 的 `AiFeedback.leaseOwner`、`AiFeedback.leaseExpiresAt`、`AiFeedback.leaseGeneration`：领取、续约、过期恢复及写入时校验有效租约和代次，模拟外部调用成功后崩溃造成重复调用，确保按记录唯一持久化，不声称外部恰好一次。成功领取原子递增持久化 `AiFeedback.claimCount`（包括崩溃）和代次，仅已知失败且当前有效租约原子递增 `AiFeedback.failureCount`；最大领取次数为服务端配置，首版 3 次（含首次领取），验证该配置是生产验收前置；最后一次有效租约可续约完成，仅已知失败或过期未完成且耗尽时转 UNAVAILABLE，否则重试。区分暂时失败重试与终态文案。测试反复领取后崩溃、最后一次续约成功、失败耗尽、过期耗尽、旧代次写入及并发领取。
- [ ] T036 在前后端配置并运行 lint、类型检查和测试脚本，覆盖参数化数据访问和幂等约束；对全部 Vue SFC 静态检查 `<script setup lang="ts">`，不预设例外；在 `specs/001-ai-study-room/quickstart.md` 记录实际命令与验证结果。

## Phase 4: 用户故事 2 — 查看专注历史（P2）

**目标**：查看本人历史、累计时长、每次积分和已保存反馈。

**独立验证**：使用预置已保存记录，验证正常与提前结束合计、积分和反馈；第二个用户不可访问这些记录。

- [ ] T023 [P] [US2] 在 `backend/test/history-isolation.spec.ts` 编写历史与汇总测试：使用两名用户和预置记录验证过滤、跨用户拒绝、总秒数先汇总后取整及每次积分；实现前确认测试失败。
- [ ] T024 [US2] 在 `backend/src/focus/history.service.ts`、`backend/src/focus/history.controller.ts` 实现记录列表及汇总接口：按认证身份过滤，返回记录、积分状态和反馈，累计依照 [data-model.md](data-model.md) 的 `FocusRecord.actualSeconds` 和 `PointsSettlement.points` 计算。
- [ ] T025 [US2] 在 `frontend/src/pages/HistoryPage.vue`、`frontend/src/stores/history.ts` 实现历史、空状态、累计时长、单次积分及反馈：结果与接口一致，待结算状态可见；依赖 T024。

## Phase 5: 用户故事 3 — 控制背景音乐（P3）

**目标**：在自习室播放、暂停一首音乐并调整音量。

**独立验证**：加载项目方确认音乐，播放、暂停、调整音量，并模拟浏览器拒绝播放；专注操作不受影响。

- [ ] T026 [P] [US3] 在 `frontend/src/components/BackgroundMusic.vue` 实现一首音乐的播放、暂停和音量控件：不提供选曲或跨会话偏好持久化，播放失败显示提示。
- [ ] T027 [US3] 在 `frontend/src/pages/StudyRoomPage.vue` 和 `frontend/src/assets/` 接入项目方确认的音乐与控件：验证浏览器限制下计时仍可开始和结束；与 T021、T026 集成。

## Phase 6: 完善与交付验证

- [ ] T028 在 `backend/test/security.spec.ts` 与评审记录中实施全面安全和正确性合并/交付门禁，不仅限鉴权及积分：核查认证授权、跨用户隔离、CSRF、密钥及日志、重置令牌、参数化锁、并发与事务原子性、幂等冲突和期限/旧键、防重复、离线恢复、积分与告警、AI/邮件外部依赖、迁移及隐私；以真实数据库和故障注入覆盖相关反例。对全部相关变更及最终集成版本完成独立复核，记录证据、发现、负责人和关闭情况；未完成复核、存在未处置的阻断问题或门禁未确认不得合并或交付/上线。依赖全部相关实现、迁移和测试完成，T030 依赖本任务通过。
- [ ] T029 在 `specs/001-ai-study-room/quickstart.md` 更新实现后的实际安装、迁移、启动、后台处理器和测试命令；明确邮件、AI 配置及项目方素材依赖。
- [ ] T030 按 `specs/001-ai-study-room/quickstart.md` 运行类型检查、自动化测试及浏览器验收：覆盖 375px/430px、核心流程、断线、AI 故障、音乐与历史；逐项验证动画禁用时的体验、对照项目方已确认视觉稿及反馈文案样例，并记录验收结果和问题。视觉稿和文案样例由项目方提供并确认是相应验收前置条件，未提供时标记未验收，不得假定通过。

## 待确认的实现前置条件

- AI 首版最大领取次数配置为 3（含首次），须验证作为生产验收前置；积分连续 PENDING 超过 10 分钟按记录去重或限频告警，离开 PENDING 恢复，渠道待确认且须在上线前落实；告警和人工介入不改变重试间隔或停止自动重试。内部到期任务不得虚构客户端幂等键。
- [ ] T037 [US1] 在 `backend/test/` 以真实 PostgreSQL 验证全部相关迁移执行后的最终 schema（包括 T004、T013、T032 及后续迁移），并核对 Prisma 映射与数据库约束：验证 `IdempotencyRecord` 每个字段类型、可空性、默认值、状态与结果合法组合、指纹及用户/操作/键唯一索引；覆盖保存和 AI 租约 owner/expiry 同空或同非空、代次及计数 NOT NULL、非负和默认值，并验证 `failureCount <= claimCount`；直接 SQL 插入及更新测试负数、failureCount 大于 claimCount、任一计数为 NULL 的反例，确认 NOT NULL 阻止 SQL CHECK 的 UNKNOWN 漏过；覆盖释放与过期后的合法组合，以及保存状态、失败分类和处置的合法与非法组合；校验积分 v1 四项不可变快照、内部键、AI 计数及相关索引。验证每个唯一索引和外键所属表、列及用户归属一致性，使用跨用户和重复数据反例，不能仅检查索引名称。对有历史数据的部署，以代表性历史数据验证回填、约束生效、记录和归属不丢失及回填后重启恢复；没有历史数据时须记录可核查的无历史数据证据，不得假定为空；无法安全回填时阻止迁移或上线并待确认处置，不凭空推导历史事实。

- [ ] T038 [US1] 在用户后续单独批准且相关方案确认后实现 [数据模型规范](data-model.md#技术候选与上线门禁)：已确认的密码学安全客户端 UUIDv4 键、内部键、服务端版本化 SHA-256 及经确认的字段规范化；以固定测试向量覆盖 Unicode、空白、整数、缺失/null、非法字段、跨语言一致性及版本升级。真实 PostgreSQL 验证 START、END、FOCUS_REWARD 占用、业务及 COMPLETED 同事务，禁止独立提交 IN_PROGRESS；并发同键同/异请求、唯一键等待超时、查询未找到的未提交竞态、回滚、崩溃及响应丢失均以原键恢复；积分 PENDING 映射不变，AI/邮件不置于事务中。
- [ ] T039 [US1] 产品、运维和安全确认保留/清理策略、客户端重试窗口、离线有效期及起点、旧键到期安全行为和开始防重复；评审待确认候选：UUIDv4 无可信时间，删除所有证据无法识别旧键；持久墓碑及其作用域和指纹、结果清理后的查询状态及响应均待确认，不预设确定状态；须评审清理与在途请求、并发清理的协调，以及隐私删除、保留期限和积分审计的冲突。可选签名到期凭证须先解决离线签发；兼容历史键与积分审计。窗口起点及期限均未确认。验证边界时刻、清理与在途请求竞争、过期旧键、长离线、跨设备、重启及活动会话结束后旧 START 重试不产生新会话；无法证明安全则阻断上线，不假定固定期限。
- [ ] T040 [US1] 按 [API 告警候选](contracts/api.md#幂等事务有效期及告警候选) 与运维落实实际渠道、限频和持久事件方案；测试稳定去重、连续 PENDING 超过 10 分钟、离开 PENDING 恢复、再次进入、重启补扫、投递失败独立重试及重复投递去重；以真实数据库和故障注入验证周期标识、激活扫描与结算竞争、激活及恢复事件与状态的事务边界、提交前后崩溃、发送成功确认前崩溃、事件顺序和迟到投递；不得假设外部恰好一次或接收方必然去重；验证故障与人工介入均不改变积分重试。渠道未落实不可宣称可用或上线。

## 依赖与执行顺序

- Phase 1 → Phase 2 → US1；T004 → T006 → T008，T005/T007 可在 T004 后并行。
- US1 的 T009–T012 可在基础设施完成后并行；T013 完成后依次执行 T031 → T033 → T032：T031 拥有 `backend/src/prisma/` 行锁与时间采样接口；T033 在 T031 交接后负责 `backend/src/focus/` 幂等数据访问；T032 在 T033 交接后负责裁决及保存事务，不并发修改共享文件；T014 调用 T031/T032，T015 在 T014/T033 完成后提供用户接口，T016 在 T014/T031/T032 完成后接入到期扫描；T017 在 T016 后实现，T037 依赖所有相关迁移（包括 T004、T013、T032 及任何后续迁移）完成后，对全部迁移后的最终 schema 执行；T010 覆盖积分告警；具体告警模型及 T017 与 T040 的实现、迁移和测试归属须确认后分配，避免重复或遗漏；T030 等待 T010、T017、T035、T037、告警渠道上线前置及其他验收条件。T018、T019、T020 在 T013 后可并行，前提是不同时写同一文件；T021 等待 T015–T020。
- T034 在 T031–T033、T021 及 T011 完成后执行，接续 T011 的前端测试文件；T035 在 T018、T032、T012 完成后执行，接续 T012 的 AI 测试文件。T022 在 T031–T034 和其任务描述中列出的 T005、T009–T012 完成后执行，接续 T034 的恢复测试文件。T036 在前后端初始化后配置并在交付时运行，完成后 T029 才更新同一个 quickstart 文件；T030 等待 T029、T036、T035、T037 和相关实现与验收前置条件；3 次配置未验证或告警渠道未落实时不得通过生产验收或上线。
- US2 的 T023 可在 T013 后与 US1 并行；T024 依赖 T014 和 T017 的记录与结算模型；T025 依赖 T024。US2 用预置数据独立验证，不依赖完成 UI 主流程。
- US3 的 T026 可在前端初始化后并行；T027 依赖 T021 和 T026，避免同时修改同一页面。
- T038、T039、T040 是包含阶段的任务，不将整个任务作为受影响实现的前置，以免循环：先分别完成并记录方案确认（T038 键与指纹及事务、T039 期限/墓碑及旧键处置、T040 渠道/周期/事件事务与投递），再实施受影响的 T013、T014、T015、T017、T020、T032、T033 及相应清理、告警实现和迁移；方案未确认时不得按候选假定实施。用户后续单独批准实现且相关方案确认后，才可按依赖编写和运行 T009–T012 等测试；方案验证与完整回归在实现及迁移后执行。
- T038–T040 的实施和全部相关迁移完成后执行 T037；迁移集合或影响最终 schema 的迁移内容变化时，重新执行 T037 并更新证据。随后完成 T038–T040 的验证及相关测试，包括 T010、T022、T034、T035、T036；T028 等待这些验证、T037 和所有相关实现、迁移及测试，完成独立复核后才可通过。T029 在实现命令明确且 T036 完成后执行。上述阶段依赖不要求 T038–T040 整体先于 T037，从而避免循环。
- T030 上线验收逐项前置：T028 安全正确性门禁通过；T029 实际运行文档完成；T036 静态检查与测试通过；T037 最终迁移 schema 和历史数据证据通过；T038 键、指纹和事务验证通过；T039 保留清理、旧键及防重复方案验证通过；T040 告警渠道、限频、事件及恢复投递验证通过；T010 和 T017 积分及告警实现测试通过；T035 的 AI 首版最大领取 3 次配置验证通过；US1、US2、US3 的相关实现和测试完成；项目方确认并提供音乐和视觉素材、视觉稿与反馈文案样例；AI 和邮件供应及配置落实。任一未满足则对应验收未通过或未验收，不得上线。

## 并行示例

- US1：T009、T010、T011、T012 分别操作独立测试文件；T018、T019、T020 分别操作 AI、场景和前端计时文件。
- US2：T023 可与 US1 实现并行；T024 完成后再接 T025。
- US3：T026 可与 US1 后端及 US2 并行；T027 在主页面完成后接入。

## 实施策略

先完成初始化、基础身份和 US1，验证可运行的专注主流程及积分幂等；再增加历史和音乐，最后统一执行浏览器和安全验收。项目方素材、视觉稿与文案样例、AI 和邮件供应方仍是交付依赖，不自行假定已提供。

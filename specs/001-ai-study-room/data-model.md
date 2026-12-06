# 数据模型

以下字段为设计契约；常规用户归属查询须以 Prisma `where` 限定服务端认证身份。用户入口的行锁在专门数据访问层的受控事务中使用参数化 SQL，同时限定资源 ID 和认证用户 ID；内部到期处理器拥有独立授权边界，不可由外部调用。时间以服务端为准。

## User

- `id`: 唯一标识；`email`: 规范化后唯一；`passwordHash`: 密码哈希；`createdAt`: 创建时间。
- `pointsBalance`: 非负整数，默认 0；与积分流水事务一致。

## PasswordReset

- `id`, `userId`, `tokenHash`, `expiresAt`, `usedAt`；一次性短期令牌，禁止存储明文。

## Task

- `id`, `userId`, `title`, `createdAt`；`title` 去除首尾空白后 1–200 字符，任务内容快照不可随客户端覆盖历史记录。

## FocusSession

- `id`, `userId`, `taskId`, `durationSeconds`, `startedAt`, `endsAt`, `endedAt`, `state`。
- `durationSeconds`: 60–7200 且为 60 的倍数；`state`: ACTIVE、COMPLETED、EARLY_ENDED。
- 每个用户至多一个 ACTIVE；通过数据库部分唯一索引保证，并发开始返回既有会话。
- `startedAt`, `endsAt`, `endedAt` 为服务端时间；完成会话 `endedAt` 为计划截止时间，提前结束为取得会话锁后采样的裁决时间。
- 状态仅 ACTIVE → COMPLETED 或 ACTIVE → EARLY_ENDED；结束请求与到期处理器锁定同一会话并在锁后采样数据库墙上时间。结束请求严格早于截止且未终态才提前结束，否则到期或返回终态；到期处理器锁后未到期不终结，已终态不覆盖。裁决及 `endedAt` 事务提交成功才生效，提交时间可晚于截止；回滚或提交前崩溃不接受。
- `saveState`: PENDING、SAVED 或 FAILED；仅终态会话具有保存状态。PENDING 表示服务端已持久化终结意图和裁决但记录未保存；SAVED 表示记录及积分、AI 待处理意图已原子提交，不表示积分已结算或 AI 已生成；FAILED 表示已知保存尝试失败。FAILED 配套持久化 `retryDisposition`（AUTO_RETRY 或 MANUAL）；`saveFailureCode` 为可空受控分类（TEMPORARY、MANUAL_REQUIRED），仅 FAILED 时非空，分别对应 AUTO_RETRY、MANUAL，恢复为 PENDING 或 SAVED 时清空。接口仅返回安全分类及处置，不返回原始异常、堆栈或敏感信息；状态查询仅对所属用户可用。
- `saveLeaseOwner`、`saveLeaseExpiresAt` 可空，`saveGeneration` 为持久化非负整数、初始 0。处理器以原子条件更新（CAS）领取 PENDING 或 AUTO_RETRY 的 FAILED，校验租约为空或已过期，递增代次、设置租约并转为 PENDING，清空失败分类；续约和所有结果写入须校验当前所有者、未过期租约与代次。领取者在同一数据库事务锁定该状态行后重新检查状态、租约及代次。过期后可重新领取；旧代次不得写入。
- 裁决事务提交终态、`endedAt`、PENDING；用户结束请求同时提交其幂等记录，内部到期处理不创建客户端幂等记录，以会话 ID、锁和状态约束去重。独立保存事务先锁定同一 FocusSession 状态行，再采样数据库墙钟（例如 clock_timestamp()），在同一事务内校验所有者、代次、状态和采样时租约未过期，然后原子创建唯一 `FocusRecord`、PENDING 积分结算意图、PENDING AI 意图并更新 SAVED、释放租约。已知失败的独立状态写入同样先锁同一行、锁后采样墙钟并校验所有者、代次、状态和有效期，仅非 SAVED 时可设 FAILED 和处置并释放租约；采样有效且事务提交成功，即使提交跨租约截止仍有效，锁等待跨截止则校验失败；迟到失败不得覆盖 SAVED 或新代次。若失败状态无法写入，保留 PENDING，租约过期后恢复。崩溃在任一事务边界均可恢复。

## FocusRecord

- `id`, `sessionId` 唯一, `userId`, `taskTitle`, `plannedSeconds`, `actualSeconds`, `status`, `createdAt`。
- `actualSeconds`: 非负整数，不超过计划时长；`status`: COMPLETED 或 EARLY_ENDED。实际时长以服务端终止时间减开始时间计算，向下取整秒。
- 正常完成与提前结束都写入记录；累计秒数为用户已保存记录之和，展示时 `floor(总秒数/60)` 分钟。

## PointsSettlement

- `id`, `recordId` 唯一, `userId`, `ruleVersion`, `actualSeconds`, `points`, `state`, `createdAt`；保存事务基于服务端记录创建不可变快照 `(recordId, ruleVersion, actualSeconds, points)`，`ruleVersion = v1`，`actualSeconds = FocusRecord.actualSeconds`，`points = floor(actualSeconds / 60)`，非负整数。意图创建后四项不变，重试使用该快照，不从客户端取值或按新规则重算。
- `internalKey`: 服务端在保存事务创建 PENDING 结算意图时由 `FocusRecord.id` 派生为 `focus-reward:<FocusRecord.id>`，与记录共同持久化；重试始终复用。以 `userId`、操作类型“专注积分结算”、`internalKey` 为幂等作用域；版本化规范指纹覆盖快照四项 `recordId`、`ruleVersion`、`actualSeconds`、`points`，同键同请求返回原结果或处理中，同键不同请求冲突。PENDING 意图是处理中唯一事实源，内部按 userId、operation、internalKey 查询时先映射该意图为处理中，不要求预先存在通用幂等记录，也不另设永久内存状态。
- `state`: PENDING 或 SETTLED；PENDING 是保存事务创建的待结算意图，不是已入账流水。`recordId` 数据库唯一约束确保每条记录最多结算一次；结算事务创建或读取通用 IdempotencyRecord 并核对指纹，幂等结果、流水确认、余额变更及 SETTLED 在同一事务提交，失败回滚并使用原键重试；完成结果包含 recordId、ruleVersion、actualSeconds、points、state=SETTLED、balanceAfter（本次结算后的余额）；重试返回保存的原结果而非当前余额。提交前崩溃回滚后按原键和快照重试，提交后崩溃或响应丢失读取原结果。0 分记录也须可核对。失败保持 PENDING，服务恢复后自动重试；连续 PENDING 超过 10 分钟触发按记录去重或限频的告警，状态不再为 PENDING 时恢复告警。告警与重试调度独立，不更改重试间隔，告警或人工介入不得停止自动重试；告警渠道待确认，为上线前置条件。

## AiFeedback

- `recordId` 唯一, `userId`, `status`, `text`, `updatedAt`；`status`: PENDING、AVAILABLE、UNAVAILABLE；保存事务创建 PENDING 意图。
- `leaseOwner`、`leaseExpiresAt` 可空，未领取或释放时均为空；`leaseGeneration` 为非负整数，初始 0，每次成功领取递增。`claimCount` 和 `failureCount` 持久化且初始 0；成功原子领取时同时递增代次和 `claimCount`，包括随后崩溃的领取；仅已知失败且当前有效租约和代次匹配时原子递增 `failureCount`。最大领取次数为服务端配置，首版为 3 次（含首次领取）；领取前检查预算，达到上限后不得再领取，但最后一次领取仍可在有效租约内续约并完成；已知失败或租约过期后如预算耗尽则条件更新为 UNAVAILABLE，否则允许恢复。最大领取次数配置验证为生产验收前置；暂时失败可重试时显示“反馈暂不可用，系统将重试”，终态 UNAVAILABLE 显示“反馈不可用”。领取、续约与过期恢复采用条件更新；结果、失败计数及状态写入必须校验当前所有者、未过期租约及领取代次，防止过期工作者覆盖新结果。外部调用可因崩溃或超时重复，按 `recordId` 唯一持久化反馈，不保证外部恰好一次；失败不影响其他数据。

- 租约字段的合法组合：保存租约的 owner 与 expiry 必须同为空或同非空；ACTIVE 会话无保存状态、失败分类、处置及保存租约；终态 PENDING 可无租约或持有租约，且失败分类和处置为空；FAILED 必须无租约并具备匹配的失败分类和处置；SAVED 必须无租约且失败分类和处置为空。非空租约可以已过期，过期由恢复处理，不等同非法数据。AI 租约 owner 与 expiry 同为空或同非空；仅 PENDING 可持有租约，AVAILABLE、UNAVAILABLE 必须释放租约。`claimCount`、`failureCount` 和代次均为 NOT NULL、非负整数且初始 0，数据库显式约束 `failureCount <= claimCount`（NOT NULL 必不可少，因为 SQL CHECK 对 NULL 为 UNKNOWN 也会通过）；不以次数达到上限单独判定持有中的最后租约无效。约束和状态转移共同保障这些组合。

## 幂等记录

- `IdempotencyRecord` 字段契约：`userId` 为非空用户标识（与 `User.id` 类型一致，外键引用 User，无默认值）；`operation` 为非空枚举 START、END、FOCUS_REWARD（无默认值）；`key` 为非空且非空串的字符串（无默认值），三者联合唯一。`requestHash` 为非空且非空串的字符串（无默认值），存版本化规范请求指纹；同一作用域的记录创建后不可改写。`state` 为非空枚举 IN_PROGRESS、COMPLETED，默认 IN_PROGRESS；`result` 为可空 JSON，默认 SQL NULL，IN_PROGRESS 必须为 SQL NULL，COMPLETED 必须为非 SQL NULL 且非 JSON null 的确定性结果快照；结果与对应请求指纹绑定，完成后两者均不可被重试覆盖。仅允许 IN_PROGRESS → COMPLETED，成功时在同一事务写入结果和状态；回滚不留下该事务的写入。数据库约束及事务逻辑共同保障合法组合。START、END、FOCUS_REWARD 的占用、业务写入及 COMPLETED 结果必须在同一短事务提交；禁止单独提交 IN_PROGRESS，不能假定不存在并发未提交记录。等待唯一键冲突或锁超时时回滚当前尝试并返回结果待确认，以原操作、原键和相同请求查询或重试。当前设计无需事务外长耗时；AI 和邮件外部调用独立于这些事务及其幂等协议。
- 内部积分的 PENDING 意图以 userId、FOCUS_REWARD、internalKey 映射为既有 IN_PROGRESS 处理中语义，不新增记录状态，即使通用幂等记录尚未提交；结算事务创建或读取对应记录并提交 COMPLETED 与结果。外部查询仅允许 START、END，不暴露 FOCUS_REWARD。
- 用户开始、结束及内部积分结算写入受保护；外部通用幂等查询仅允许用户开始和结束操作，内部结算按键查询不对外暴露；指纹覆盖版本化的规范化业务参数及目标资源（结束包含 sessionId；开始包含规范化标题和时长；结算包含不可变快照的 `recordId`、`ruleVersion`、`actualSeconds`、`points`），不含认证凭据或客户端时间。同键同请求返回原结果或进行中状态，同键不同请求冲突。接受裁决与对应幂等记录同事务提交；失败或提交前崩溃回滚，提交后响应丢失可查询或重试。查询未找到可能是并发事务尚未提交，不证明未提交；重试沿用原键，由唯一约束及事务等待、冲突后读取协调，禁止换键或依据未找到断言未接受。

### 技术候选与上线门禁

- 用户已确认客户端幂等键采用密码学安全生成的 UUID v4；每个逻辑操作一个键，使用小写标准连字符格式，校验版本位 4 和 RFC 变体位，持久化原键和原请求并在重试时复用，不因超时换键。内部键规则不变：`focus-reward:<FocusRecord.id>`，创建后持久化并复用；不得由客户端使用。该确认仅适用于客户端幂等键；sessionId、recordId 采用 UUID v4 仅为候选，尚待确认，兼容性及历史数据迁移须验证，不能假定历史 ID 已符合。
- 指纹采用服务端计算的 SHA-256，存储格式 `v1:` 加 64 位小写十六进制，共 67 个 ASCII 字符；`v1` 是指纹规范版本，与积分规则版本独立。禁止接收或信任客户端指纹；身份由认证决定并在作用域中，不进入哈希，键、凭据和客户端时间也不进入哈希。验证失败不占键；未来版本须按已有记录的版本规范比对，不能直接以新算法重算旧记录。

### v1 指纹规范（设计，实施前验证）

以下细节和向量为待确认候选，实施前须确认技术可行性和产品语义；不改变已确认的客户端幂等键与服务端 SHA-256 决定。严格 JSON 规则仅分别适用于 START/END 请求和 FOCUS_REWARD 内部快照，不影响认证接口。原始 JSON 词法保留、重复键检测及解析器能力待技术确认。标题 trim、NFC、码点计数和规范化值持久化均待确认；PostgreSQL 文本不支持 U+0000，候选方案为持久化前拒绝含 NUL 的标题，须确认并验证，不能仅依赖 JSON 转义。sessionId/recordId UUID v4 格式亦为候选。

- 字段白名单：START 仅请求体 `title`、`durationMinutes`，均必填、无默认值；END 仅路径 `sessionId`，请求体为空对象或无请求体，均不引入业务字段；FOCUS_REWARD 仅服务端不可变快照 `recordId`、`ruleVersion`、`actualSeconds`、`points`，均必填、无默认值。未知字段、重复 JSON 对象键、缺失、null 或类型错误均拒绝，不能静默忽略；拒绝客户端提交指纹、用户 ID、结束时间或结算快照。无请求体与空对象对 END 等价。
- START 的 `title` 为合法 Unicode 标量序列，先按 Unicode 15.0 的 White_Space 集合（U+0009–U+000D、U+0020、U+0085、U+00A0、U+1680、U+2000–U+200A、U+2028、U+2029、U+202F、U+205F、U+3000）移除两端字符，再按 Unicode 15.0 NFC 规范化，结果按码点计 1–200；空串拒绝。`durationMinutes` 为 JSON 整数字面量 1–120，拒绝小数、指数、字符串、布尔值和负零；业务写入以规范化标题及其分钟数乘 60 为准。
- `sessionId`、`recordId` 采用标准 8-4-4-4-12 连字符 UUID v4，允许 ASCII 大小写输入并转小写，严格验证版本位 4 和变体位 8、9、a、b，不接受空格、花括号或其他格式；内部 recordId 使用持久化 ID，不由客户端提供。`ruleVersion` 精确为 `v1`；`actualSeconds` 为 0–7200 整数，`points` 为非负整数且等于 `floor(actualSeconds / 60)`，并须与持久化记录和快照一致。内部整数无默认值，不接受浮点或字符串。
- 依次构造 START `["v1","START",title,durationMinutes]`、END `["v1","END",sessionId]`、FOCUS_REWARD `["v1","FOCUS_REWARD",recordId,ruleVersion,actualSeconds,points]`。输出 JSON 数组不含结构性空白，整数十进制无前导零；字符串以双引号包围，`"`、`\\` 分别转义为 `\"`、`\\`，U+0000–U+001F 一律转义为小写四位 `\u00xx`，其他 Unicode 标量原样输出，不转义斜线。以无 BOM UTF-8 编码，不附换行；对这些确切字节计算 SHA-256。输入 JSON 必须为有效 UTF-8，拒绝非法编码和未配对代理项。规范化后的值用于比较及业务写入。

#### 候选固定测试向量

以下原始输入使用 JSON 转义明确表示；字节列为规范数组的 UTF-8 十六进制，无 BOM、无换行。所列 SHA-256 已独立按所列字节核对；这不证明候选规范已批准或实现正确，实施测试尚未运行。候选存储格式前置 `v1:`。

| 操作及原始输入 | 精确规范文本 | UTF-8 字节（hex） | SHA-256（hex） |
| --- | --- | --- | --- |
| START 请求体 `{"title":"  Café  ","durationMinutes":25}` | `["v1","START","Café",25]` | `5b227631222c225354415254222c22436166c3a9222c32355d` | `fed5f9e71c351834720f1b5bce089f935d229cc6239a17ffaa517d7f8c105c06` |
| END 路径 `550E8400-E29B-41D4-A716-446655440000`，无请求体 | `["v1","END","550e8400-e29b-41d4-a716-446655440000"]` | `5b227631222c22454e44222c2235353065383430302d653239622d343164342d613731362d343436363535343430303030225d` | `3ea02d1b52a3ee01753718b03700b6573673f01863a2c43b3b99b1f86cd1e7e1` |
| FOCUS_REWARD 服务端快照 `{"recordId":"123e4567-e89b-42d3-a456-426614174000","ruleVersion":"v1","actualSeconds":125,"points":2}` | `["v1","FOCUS_REWARD","123e4567-e89b-42d3-a456-426614174000","v1",125,2]` | `5b227631222c22464f4355535f524557415244222c2231323365343536372d653839622d343264332d613435362d343236363134313734303030222c227631222c3132352c325d` | `398a1d4760ffe69d77aaf8bda6f8f7d63343738aa518faea91b410951eed0c38` |
- 保留与清理、客户端最大重试窗口、离线请求有效期、窗口起点和旧键到期后的安全响应及处理均待产品、运维、安全共同确认，不能假定固定期限。保留期须覆盖已批准的重试窗口、离线有效期及在途请求，并有不允许旧键重新执行的可验证清理/墓碑或其他机制；不能安全判断时保持待确认并人工处置，禁止静默换键。开始请求结果未知时，即使活动会话已结束也可能产生第二次开始；防重复方案须覆盖跨设备、重启、清理及过期，未确认并验证前阻断上线。清理不得删除 PENDING 积分意图或破坏账务审计和恢复。

## 持久化后台处理

- 待完成会话、待结算记录与待反馈状态均可查询；处理器以条件更新、租约或锁确保并发领取，并在失败后重试。
- 用户离线结束请求在浏览器本地暂存，仅为待同步而非服务端已接受或会话提前结束；同步时使用原用户操作、会话标识、请求及幂等键，不提交可信结束时间。提示浏览器清理存储或设备丢失可能丢失请求，重连后尽快重试，最终结果以服务端裁决为准。未找到、超时或断连保持结果待确认；首版不实现额外拒绝协调，单次拒绝不证明逻辑请求未接受，仅明确契约且验证证据支持时才能显示未保存。

<script setup lang="ts">
import StudyCharacters from '../components/StudyCharacters.vue'
</script>

<template>
  <div class="app-shell">
    <header class="header">
      <a
        class="brand"
        href="/"
        aria-label="QuietCove 首页"
      ><span class="brand-mark">✳</span> QuietCove</a>
      <span class="preview-badge">静态预览</span>
    </header>

    <main>
      <div class="intro">
        <p class="eyebrow">
          YOUR LITTLE STUDY COVE
        </p>
        <h1>给自己一段<br><em>安静的时光。</em></h1>
        <p class="intro-copy">
          放慢一点，和自习搭子一起，<br>在这里专注于眼前的事。
        </p>
      </div>

      <section
        class="room-card"
        aria-labelledby="room-title"
      >
        <div class="room-heading">
          <div>
            <p class="eyebrow">
              THE STUDY ROOM
            </p><h2 id="room-title">
              静谧自习室
            </h2>
          </div>
          <span class="room-label"><span /> 安静的角落</span>
        </div>
        <div
          class="scene"
          aria-label="温暖的自习室插画"
        >
          <div
            class="window"
            aria-hidden="true"
          >
            <div class="sun" /><div class="hill hill-one" /><div class="hill hill-two" />
          </div>
          <div
            class="plant"
            aria-hidden="true"
          >
            <span>✳</span><i />
          </div>
          <div
            class="wall-frame"
            aria-hidden="true"
          >
            ✦
          </div>
          <StudyCharacters />
          <div
            class="floor"
            aria-hidden="true"
          />
        </div>
        <div class="room-footer">
          <span>一间留给自己的小屋</span><span>✦ &nbsp;慢慢来，没关系</span>
        </div>
      </section>

      <section
        class="note"
        aria-labelledby="note-title"
      >
        <div
          class="note-icon"
          aria-hidden="true"
        >
          ✦
        </div>
        <div>
          <h2 id="note-title">
            此刻，只需要安心待在这里
          </h2><p>这是自习室的静态展示。专注计时、记录和 AI 反馈尚未开放。</p>
        </div>
      </section>
    </main>
    <footer>QUIETCOVE <span>·</span> 为专注留一点空间</footer>
  </div>
</template>

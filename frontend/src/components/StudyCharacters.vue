<script setup lang="ts">
const characters = [
  { name: '你', description: '你的自习角落', kind: 'learner' },
  { name: '自习搭子', description: '安静陪伴你', kind: 'companion' },
] as const
</script>

<template>
  <div
    class="characters"
    aria-label="自习室角色"
  >
    <div
      v-for="character in characters"
      :key="character.kind"
      class="character"
    >
      <div
        class="avatar"
        :class="character.kind"
        aria-hidden="true"
      >
        <span class="hair" />
        <span class="face"><i /><i /></span>
        <span class="body" />
        <span class="book" />
      </div>
      <strong>{{ character.name }}</strong>
      <span>{{ character.description }}</span>
    </div>
  </div>
</template>

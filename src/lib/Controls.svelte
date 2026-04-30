<script lang="ts">
  type Props = {
    canLoad: boolean;
    ready: boolean;
    speechSupported: boolean;
    recording: boolean;
    text: string;
    onLoad: () => void;
    onMic: () => void;
    onSend: () => void;
  };

  let {
    canLoad,
    ready,
    speechSupported,
    recording,
    text = $bindable(),
    onLoad,
    onMic,
    onSend,
  }: Props = $props();

  function onKeyDown(ev: KeyboardEvent) {
    if (ev.key === "Enter" && !ev.shiftKey) {
      ev.preventDefault();
      onSend();
    }
  }
</script>

<section class="controls">
  <button type="button" disabled={!canLoad} onclick={onLoad}>モデルをロード</button>
  <button
    type="button"
    id="mic"
    class:recording
    disabled={!ready || !speechSupported}
    title={speechSupported ? "" : "このブラウザは Web Speech API 非対応です"}
    onclick={onMic}
  >
    🎙 話す
  </button>
  <input
    type="text"
    bind:value={text}
    placeholder="テキストでも質問できます (例: 2024年の月別売上をグラフで)"
    disabled={!ready}
    onkeydown={onKeyDown}
  />
  <button type="button" disabled={!ready} onclick={onSend}>送信</button>
</section>

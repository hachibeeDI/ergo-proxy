import { mount } from "svelte";
import App from "./App.svelte";
import "./styles.css";

const target = document.getElementById("root");
if (!target) throw new Error("Missing #root mount target");

export default mount(App, { target });

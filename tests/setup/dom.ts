import { dom } from "./initDom.ts";
import { afterEach } from "node:test";
import { cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
  dom.window.localStorage.clear();
  dom.window.document.body.innerHTML = "<div id=\"root\"></div>";
});

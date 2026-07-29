import path from "path";
import ts from "rollup-plugin-typescript2";
import dts from "rollup-plugin-dts";

const input = "./src/core/index.ts";

export default [
    {
        input,
        output: [
            { file: path.resolve(__dirname, "dist/index.esm.js"), format: "es", exports: "default" },
            { file: path.resolve(__dirname, "dist/index.cjs.js"), format: "cjs", exports: "default" },
            { file: path.resolve(__dirname, "dist/index.js"), format: "umd", name: "Tracker", exports: "default" },
        ],
        plugins: [
            ts({
                // 覆盖 rpt2 默认 include（默认使用 `*.ts+(|x)` extglob，
                // 在新版 @rollup/pluginutils/picomatch 下无法匹配绝对路径，导致 transform 被跳过）
                include: ["**/*.ts", "**/*.tsx"],
                exclude: ["**/*.d.ts"],
            }),
        ],
    },
    {
        input,
        output: [{ file: path.resolve(__dirname, "dist/index.d.ts"), format: "es" }],
        plugins: [dts()],
    },
];

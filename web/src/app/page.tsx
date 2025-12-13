export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-emerald-50 text-zinc-900">
      <main className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-16">
        <header className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-emerald-700">
              Learning Digital Twin / MVP scaffold
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-zinc-900">
              行動ログから予兆を検知する学習支援アプリ
            </h1>
            <p className="mt-2 max-w-2xl text-base text-zinc-700">
              Next.js + Supabase + Safari Extension + Python ML。まずはローカルで動かし、接続とデータの流れを確認します。
            </p>
          </div>
          <div className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-emerald-800 shadow">
            Step 1: Bootstrapped
          </div>
        </header>

        <section className="grid gap-6 md:grid-cols-2">
          <article className="rounded-2xl border border-emerald-200/80 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-zinc-900">Web App</h2>
            <p className="mt-2 text-sm text-zinc-700">
              Next.js(App Router) + Tailwind v4 + ESLint/Prettier。Supabase との通信は API Routes から開始できます。
            </p>
            <div className="mt-4 space-y-2 text-sm font-mono text-zinc-800">
              <p className="rounded-lg bg-zinc-50 px-3 py-2">
                npm install
                <br />
                npm run dev
              </p>
              <p className="rounded-lg bg-zinc-50 px-3 py-2">
                cp .env.local.example .env.local
              </p>
            </div>
            <p className="mt-3 text-xs text-zinc-600">
              src/components ・ src/lib ・ src/api を用意済み。@/ でエイリアス解決できます。
            </p>
          </article>

          <article className="rounded-2xl border border-emerald-200/80 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-zinc-900">Supabase 接続</h2>
            <p className="mt-2 text-sm text-zinc-700">
              .env.local に Supabase の URL と anon key を設定。環境変数が欠けているときはクライアント初期化で明示的にエラーにします。
            </p>
            <div className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              GET /api/health で activity_logs テーブルに接続し、エラーなら設定のヒントを返します。
            </div>
            <p className="mt-3 text-xs text-zinc-600">
              DB 側では activity_logs(id, label, created_at) を想定。後続で行動ログ保存を拡張。
            </p>
          </article>

          <article className="rounded-2xl border border-emerald-200/80 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-zinc-900">Python ML</h2>
            <p className="mt-2 text-sm text-zinc-700">
              ml/ ディレクトリに venv とロジスティック回帰のダミー学習コードを配置。行動特徴量から予兆確率を算出する流れを確認できます。
            </p>
            <div className="mt-3 rounded-lg bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-800">
              python3 -m venv ml/.venv
              <br />
              source ml/.venv/bin/activate
              <br />
              pip install -r ml/requirements.txt
              <br />
              python ml/main.py
            </div>
          </article>

          <article className="rounded-2xl border border-emerald-200/80 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-zinc-900">Safari 拡張</h2>
            <p className="mt-2 text-sm text-zinc-700">
              Manifest v3 の雛形を safari-extension/ に配置。youtube.com のみで video 要素を監視し、再生/停止イベントをログ出力します。
            </p>
            <div className="mt-3 rounded-lg bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-800">
              open Xcode → File &gt; New &gt; Project → Safari Web Extension → 生成済みフォルダを指定
            </div>
            <p className="mt-3 text-xs text-zinc-600">
              通信や視聴時間保存は未実装。ここから Supabase API に送信する処理を追加予定。
            </p>
          </article>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-zinc-900">進め方メモ</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-zinc-700">
            <li>API Routes 経由で Supabase へ書き込み → Safari Extension からも同じエンドポイントを利用。</li>
            <li>Python の推論結果を API に渡し、フロントで早期アラートを表示する導線を追加予定。</li>
            <li>UI は Tailwind コンポーネントを src/components に切り出し、状態管理は必要に応じて導入。</li>
          </ul>
        </section>
      </main>
    </div>
  );
}

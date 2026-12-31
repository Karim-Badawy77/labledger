<template>
    <div class="app-shell">
        <a class="skip-link" href="#page-content">Skip to content</a>
        <header class="site-header">
            <RouterLink class="brand" to="/items"
                ><span class="brand-mark">
                    <img :src="brandLogo" alt="" width="40" height="40" />
                </span>
                <span>
                    <strong>LabLedger</strong><small>Inventory</small></span
                ></RouterLink
            >
            <nav aria-label="Primary navigation">
                <RouterLink to="/items">Inventory</RouterLink>
                <RouterLink to="/history">History</RouterLink>
                <RouterLink class="nav-add" to="/items/new"
                    ><span>New item</span></RouterLink
                >
                <a
                    v-if="sparePartsPdf"
                    class="nav-add"
                    :href="sparePartsPdf"
                    target="_blank"
                    rel="noopener"
                >
                    Spare parts stock
                </a>
                <button
                    type="button"
                    class="nav-add"
                    data-testid="health-check"
                    @click="checkHealth"
                >
                    Check server
                </button>
            </nav>
            <div class="workspace-controls">
                <label class="theme-control">
                    <span>Theme</span>
                    <select :value="theme" @change="setTheme($event.target.value)">
                        <option value="system">System</option>
                        <option value="light">Light</option>
                        <option value="dark">Dark</option>
                    </select>
                </label>
            </div>
        </header>
        <div id="page-content" class="workspace-content" tabindex="-1">
            <RouterView />
        </div>
        <footer class="site-footer">
            <span>LabLedger / Inventory</span>
            <span class="developer-credit"
                >This application was developed by
                <a
                    href="https://wa.me/201025175196"
                    target="_blank"
                    rel="noopener noreferrer"
                    >K.Badawy</a
                ></span
            >
        </footer>
    </div>
</template>

<script setup>
import { ref } from "vue";
import { apiRequest } from "@/lib/api";

const [sparePartsPdf] = Object.values(
    import.meta.glob("../../../assets/spare-parts.pdf", {
        eager: true,
        import: "default",
        query: "?url",
    }),
);
const brandLogo = "/assets/PCB Logo1.png";
const theme = ref(document.documentElement.dataset.theme || "system");

function setTheme(value) {
    theme.value = value;
    document.documentElement.dataset.theme = value;
    try {
        localStorage.setItem("labledger-theme", value);
    } catch {
        // The current document can still use the selected theme.
    }
}

async function checkHealth() {
    let timeOut = 5000;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), timeOut);
    const timeoutResponse = new Promise((_, reject) => {
        window.setTimeout(
            () => reject(new Error("Health check timed out")),
            timeOut,
        );
    });
    try {
        await Promise.race([
            apiRequest("/api/health", { signal: controller.signal }),
            timeoutResponse,
        ]);
        window.alert("Server is Live");
    } catch {
        window.alert("No response");
    } finally {
        window.clearTimeout(timeout);
    }
}
</script>

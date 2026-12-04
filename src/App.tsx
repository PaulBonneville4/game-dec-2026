import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PhaserGame } from './PhaserGame';
import { IosInstallHint } from './ui/IosInstallHint';
import { JuryPanel } from './ui/JuryPanel';
import { OfflineModal } from './ui/OfflineModal';
import { QueenBubble } from './ui/QueenBubble';
import { ResourceBar } from './ui/ResourceBar';
import { TopBar } from './ui/TopBar';
import { ColoniesTab } from './ui/tabs/ColoniesTab';
import { QueenTab } from './ui/tabs/QueenTab';
import { SettingsTab } from './ui/tabs/SettingsTab';
import { VassalsTab } from './ui/tabs/VassalsTab';
import { WorkersTab } from './ui/tabs/WorkersTab';

type TabId = 'queen' | 'colonies' | 'workers' | 'vassals' | 'settings';
const TABS: readonly TabId[] = ['queen', 'colonies', 'workers', 'vassals', 'settings'];

function TabContent({ tab }: { tab: TabId }): ReactNode {
    switch (tab) {
        case 'queen':
            return <QueenTab />;
        case 'colonies':
            return <ColoniesTab />;
        case 'workers':
            return <WorkersTab />;
        case 'vassals':
            return <VassalsTab />;
        case 'settings':
            return <SettingsTab />;
    }
}

function App() {
    const { t } = useTranslation();
    const [tab, setTab] = useState<TabId>('queen');
    const [juryOpen, setJuryOpen] = useState(false);

    return (
        <div className="app-bg">
            <div className="shell">
                <IosInstallHint />
                <TopBar onSecret={() => setJuryOpen(true)} />
                <div className="scene">
                    <PhaserGame />
                    {juryOpen && <JuryPanel onClose={() => setJuryOpen(false)} />}
                    <QueenBubble />
                </div>
                <ResourceBar />
                <main className="panel" id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
                    <TabContent tab={tab} />
                </main>
                <nav className="tabs" role="tablist" aria-label={t('tabs.label')}>
                    {TABS.map((id) => (
                        <button
                            key={id}
                            id={`tab-${id}`}
                            type="button"
                            role="tab"
                            aria-selected={tab === id}
                            aria-controls="panel"
                            aria-label={id === 'settings' ? t('tabs.settingsLabel') : undefined}
                            className={`tab${tab === id ? ' is-active' : ''}${id === 'settings' ? ' tab-icon' : ''}`}
                            data-testid={`tab-${id}`}
                            onClick={() => setTab(id)}
                        >
                            {t(`tabs.${id}`)}
                        </button>
                    ))}
                </nav>
            </div>
            <OfflineModal />
        </div>
    );
}

export default App;

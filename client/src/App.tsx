import { Switch, Route } from "wouter";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Web3Provider } from "@/contexts/Web3Context";
import NotFound from "@/pages/not-found";
import Landing from "@/pages/Landing";
import Dex from "@/pages/Dex";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Landing}/>
      <Route path="/dex" component={Dex}/>
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <Web3Provider>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </Web3Provider>
  );
}

export default App;

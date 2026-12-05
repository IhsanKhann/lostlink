package pk.lostlink.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(pk.lostlink.app.node.LostLinkPlugin.class);   // door D1' (before super.onCreate)
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}

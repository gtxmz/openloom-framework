/*import { dyComponentsApi } from "@/api/modules/dyComponents";
import { DynamicComponent } from "@/api/interface";

function appComponent(item: DynamicComponent.CompiledComponent) {
  item.compiledJs = `(function(){
        ${item.compiledJs}
    })()`;
  let componentStyle = document.createElement("style");
  componentStyle.innerHTML = item.compiledCss;
  document.head.appendChild(componentStyle);
  window.app.component(item.name, eval(item.compiledJs));
}

export async function loadDynamicComponent() {
  await dyComponentsApi()
    .getList()
    .then(res => {
      res.data.forEach(item => {
        appComponent(item);
      });
    });
}*/

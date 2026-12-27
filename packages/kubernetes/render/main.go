//go:build js && wasm

// Helm and Kustomize for a page: the files of a repository go in, and what they build to comes out. There is no cluster, no
// disk and no network here. The calls are in ../src/worker.js.
package main

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"path"
	"strings"
	"syscall/js"

	"helm.sh/helm/v3/pkg/chart/loader"
	"helm.sh/helm/v3/pkg/chartutil"
	"helm.sh/helm/v3/pkg/engine"
	"sigs.k8s.io/kustomize/api/krusty"
	"sigs.k8s.io/kustomize/api/types"
	"sigs.k8s.io/kustomize/kyaml/filesys"
)

var (
	files = map[string][]byte{}
	disk  = filesys.MakeFsInMemory()
)

// offline refuses the web at once. A request that waits for an answer would stop the program.
type offline struct{}

func (offline) RoundTrip(r *http.Request) (*http.Response, error) {
	return nil, errors.New("there is no network here, so it is not loaded")
}

// answer gives {ok} or {error} as JSON. A panic of a chart is an error of that chart, not the end of the program.
func answer(f func(in []byte) (any, error)) js.Func {
	return js.FuncOf(func(_ js.Value, a []js.Value) (out any) {
		say := func(v any, err error) string {
			o := map[string]any{"ok": v}
			if err != nil {
				o = map[string]any{"error": err.Error()}
			}
			b, _ := json.Marshal(o)
			return string(b)
		}
		defer func() {
			if r := recover(); r != nil {
				out = say(nil, fmt.Errorf("%v", r))
			}
		}()
		return say(f([]byte(a[0].String())))
	})
}

// load takes the files of a repository, by their path in it. Those in `Bytes` are base64.
func load(in []byte) (any, error) {
	var a struct{ Text, Bytes map[string]string }
	if err := json.Unmarshal(in, &a); err != nil {
		return nil, err
	}
	files, disk = map[string][]byte{}, filesys.MakeFsInMemory()
	for n, t := range a.Text {
		files[n] = []byte(t)
	}
	for n, t := range a.Bytes {
		b, err := base64.StdEncoding.DecodeString(t)
		if err != nil {
			return nil, err
		}
		files[n] = b
	}
	for n, b := range files {
		if err := disk.WriteFile("/"+n, b); err != nil {
			return nil, err
		}
	}
	return len(files), nil
}

// kustomize builds one folder, as Flux does: a file may come from any folder of the repository.
func kustomize(in []byte) (any, error) {
	var a struct{ Path string }
	if err := json.Unmarshal(in, &a); err != nil {
		return nil, err
	}
	o := krusty.MakeDefaultOptions()
	o.LoadRestrictions = types.LoadRestrictionsNone
	m, err := krusty.MakeKustomizer(o).Run(disk, "/"+a.Path)
	if err != nil {
		return nil, err
	}
	y, err := m.AsYaml()
	return string(y), err
}

// helm renders one chart. `Places` says which folders of the repository make the chart, and where in it each one goes.
func helm(in []byte) (any, error) {
	var a struct {
		Places          []struct{ From, To string }
		Defaults        *string // in place of the values.yaml of the chart
		Values          string
		Name, Namespace string
		Version         string
		ApiVersions     []string
	}
	if err := json.Unmarshal(in, &a); err != nil {
		return nil, err
	}
	chart := map[string][]byte{}
	for _, p := range a.Places {
		for n, b := range files {
			if rest, ok := strings.CutPrefix(n, p.From+"/"); ok {
				chart[p.To+rest] = b
			}
		}
	}
	if a.Defaults != nil {
		chart["values.yaml"] = []byte(*a.Defaults)
	}
	var list []*loader.BufferedFile
	for n, b := range chart {
		list = append(list, &loader.BufferedFile{Name: n, Data: b})
	}
	c, err := loader.LoadFiles(list)
	if err != nil {
		return nil, err
	}
	if c.Metadata.Type == "library" {
		return nil, fmt.Errorf("%s is a library chart: it cannot be installed", c.Name())
	}
	vals, err := chartutil.ReadValues([]byte(a.Values))
	if err != nil {
		return nil, err
	}
	if err := chartutil.ProcessDependenciesWithMerge(c, vals); err != nil {
		return nil, err
	}
	version, err := chartutil.ParseKubeVersion(a.Version)
	if err != nil {
		return nil, err
	}
	caps := chartutil.DefaultCapabilities.Copy()
	caps.KubeVersion = *version
	caps.APIVersions = append(caps.APIVersions, a.ApiVersions...)
	if c.Metadata.KubeVersion != "" && !chartutil.IsCompatibleRange(c.Metadata.KubeVersion, version.String()) {
		return nil, fmt.Errorf("the chart needs Kubernetes %s, and the version here is %s", c.Metadata.KubeVersion, version)
	}
	r, err := chartutil.ToRenderValues(c, vals, chartutil.ReleaseOptions{Name: a.Name, Namespace: a.Namespace, Revision: 1, IsInstall: true}, caps)
	if err != nil {
		return nil, err
	}
	out, err := engine.Render(c, r)
	for n, t := range out {
		if strings.TrimSpace(t) == "" || path.Base(n) == "NOTES.txt" || strings.HasPrefix(path.Base(n), "_") {
			delete(out, n)
		}
	}
	return out, err
}

func sum(in []byte) (any, error) {
	h := sha256.Sum256(in)
	return hex.EncodeToString(h[:]), nil
}

func main() {
	http.DefaultTransport = offline{}
	js.Global().Set("render", js.ValueOf(map[string]any{"load": answer(load), "kustomize": answer(kustomize), "helm": answer(helm), "sum": answer(sum)}))
	select {}
}
